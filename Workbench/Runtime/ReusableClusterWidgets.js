/*============================================================================================================================================
                                                  REUSABLECLUSTERWIDGETS.JS
============================================================================================================================================*/
// 🧩 Modular reusable WebGL2 automotive gauge, dial, ribbon, gear, status & telemetry UI widgets mirroring ReusableClusterWidgets.cpp

import { GaugeComponents } from "./ModularGaugeComponents.js";

const kPi       = Math.PI;
const kDegToRad = Math.PI / 180.0;

export const ReusableClusterWidgets = {
    resolveDriveProfileTitle(profile)
    {
        const titles = ["COMFORT", "SPORT", "TRACK", "DRIFT"];
        return titles[profile] || "SPORT";
    },

    formatTransmissionGearLabel(activeGear)
    {
        if (activeGear < 0) return "R";
        if (activeGear === 0) return "N";
        return String(Math.min(99, Math.max(1, Math.round(activeGear))));
    },

    convertDigitsToChiseledCodes(str)
    {
        let out = "";
        for (let i = 0; i < str.length; i++)
        {
            const ch   = str[i];
            const code = ch.charCodeAt(0);
            if (code >= 48 && code <= 57) out += String.fromCharCode(16 + (code - 48));
            else if (ch === "R") out += String.fromCharCode(26);
            else if (ch === "N") out += String.fromCharCode(27);
            else out += ch;
        }
        return out;
    },

    appendFuelDispenserIcon(buf, cx, cy, scale, foregroundTint, cutoutTint, enableLeftDoorArrow)
    {
        if (enableLeftDoorArrow)
        {
            GaugeComponents.appendChevronSignal(
                buf, cx - 15.5 * scale, cy + 1.0 * scale,
                4.2 * scale, 1.5 * scale, 2.8 * scale, kPi, 0.0, foregroundTint);
        }
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: cx, centerY: cy,
            widthPx: 15.0 * scale, heightPx: 22.0 * scale,
            cornerRadiusPx: 2.4 * scale,
            primaryColor: foregroundTint, secondaryColor: foregroundTint,
        });
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: cx, centerY: cy - 5.2 * scale,
            widthPx: 10.2 * scale, heightPx: 6.6 * scale,
            cornerRadiusPx: 1.2 * scale,
            primaryColor: cutoutTint, secondaryColor: cutoutTint,
        });
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: cx, centerY: cy + 11.6 * scale,
            widthPx: 19.0 * scale, heightPx: 2.6 * scale,
            cornerRadiusPx: 1.0 * scale,
            primaryColor: foregroundTint, secondaryColor: foregroundTint,
        });
        GaugeComponents.appendQuadraticBezier(
            buf,
            cx + 7.2 * scale, cy - 1.5 * scale,
            cx + 14.5 * scale, cy + 8.5 * scale,
            cx + 12.2 * scale, cy - 6.5 * scale,
            1.15 * scale, foregroundTint, foregroundTint);
        GaugeComponents.appendOrientedBar(
            buf,
            cx + 12.2 * scale, cy - 6.5 * scale,
            cx + 9.2 * scale, cy - 10.2 * scale,
            2.1 * scale, foregroundTint, 0.8 * scale);
    },

    appendCoolantThermometerIcon(buf, cx, cy, scale, foregroundTint)
    {
        GaugeComponents.appendOrientedBar(buf, cx, cy - 11.5 * scale, cx, cy + 2.5 * scale, 2.6 * scale, foregroundTint, 1.2 * scale);
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: cx, centerY: cy + 3.2 * scale,
            widthPx: 6.4 * scale, heightPx: 6.4 * scale,
            cornerRadiusPx: 3.2 * scale,
            primaryColor: foregroundTint, secondaryColor: foregroundTint,
        });
        for (let i = 0; i < 3; i++)
        {
            const ty = cy - (9.5 - i * 3.8) * scale;
            GaugeComponents.appendOrientedBar(buf, cx + 1.2 * scale, ty, cx + 5.8 * scale, ty, 1.6 * scale, foregroundTint, 0.6 * scale);
        }
        for (let row = 0; row < 2; row++)
        {
            const wy = cy + (7.8 + row * 4.2) * scale;
            GaugeComponents.appendQuadraticBezier(buf, cx - 11.5 * scale, wy, cx - 5.8 * scale, wy - 2.4 * scale, cx, wy, 1.05 * scale, foregroundTint, foregroundTint);
            GaugeComponents.appendQuadraticBezier(buf, cx, wy, cx + 5.8 * scale, wy + 2.4 * scale, cx + 11.5 * scale, wy, 1.05 * scale, foregroundTint, foregroundTint);
        }
    },

    appendSegmentedLevelBar(buf, desc)
    {
        const clampedFill  = Math.max(0.0, Math.min(1.0, desc.normalizedFill01));
        const segmentCount = desc.segmentCount ?? 4;
        const activeTint   = desc.activeTint   || [0.84, 0.87, 0.91, 0.98];
        const inactiveTint = desc.inactiveTint || [0.24, 0.26, 0.30, 0.90];

        for (let i = 0; i < segmentCount; i++)
        {
            const lit = (clampedFill * segmentCount > i + 0.15);
            const col = lit ? activeTint : inactiveTint;
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: desc.originX + i * desc.segmentPitchPx,
                centerY: desc.centerY,
                widthPx: desc.segmentWidthPx,
                heightPx: desc.segmentHeightPx,
                cornerRadiusPx: 1.0,
                primaryColor: col,
                secondaryColor: col,
            });
        }
        const underlineY = desc.centerY + (desc.underlineOffsetY ?? 8.0);
        if (desc.enableLeftUnderline)
        {
            GaugeComponents.appendOrientedBar(buf, desc.leftUnderlineStartX, underlineY, desc.leftUnderlineEndX, underlineY, 3.2, desc.leftUnderlineTint, 0.8);
        }
        if (desc.enableRightUnderline)
        {
            GaugeComponents.appendOrientedBar(buf, desc.rightUnderlineStartX, underlineY, desc.rightUnderlineEndX, underlineY, 3.2, desc.rightUnderlineTint, 0.8);
        }
    },

    appendCurvedFlankGauge(buf, desc)
    {
        const spanRad = desc.bottomAngleRad - desc.topAngleRad;
        GaugeComponents.appendCircularArc(buf, {
            centerX: desc.arcCenterX,
            centerY: desc.arcCenterY,
            innerRadiusPx: desc.arcRadiusPx - 1.5,
            outerRadiusPx: desc.arcRadiusPx + 1.5,
            startAngleRad: desc.topAngleRad,
            sweepAngleRad: spanRad,
            startColor: desc.trackTint,
            endColor: desc.trackTint,
        });
        for (const er of [desc.topAngleRad, desc.bottomAngleRad])
        {
            const ex = desc.arcCenterX + Math.cos(er) * desc.arcRadiusPx;
            const ey = desc.arcCenterY + Math.sin(er) * desc.arcRadiusPx;
            GaugeComponents.appendOrientedBar(buf, ex + desc.tickLeftOffsetPx, ey, ex + desc.tickRightOffsetPx, ey, 2.0, desc.trackTint, 0.6);
        }
        if (!desc.suppressNearZero || desc.normalizedFill01 > 0.01)
        {
            GaugeComponents.appendCircularArc(buf, {
                centerX: desc.arcCenterX,
                centerY: desc.arcCenterY,
                innerRadiusPx: desc.arcRadiusPx - desc.fillHalfWidthPx,
                outerRadiusPx: desc.arcRadiusPx + desc.fillHalfWidthPx,
                startAngleRad: desc.bottomAngleRad,
                sweepAngleRad: -spanRad * desc.normalizedFill01,
                haloRadiusPx: desc.fillGlareRadiusPx,
                startColor: desc.activeFillTint,
                endColor: desc.activeFillTint,
            });
        }
    },

    appendCurvedSegmentArc(buf, desc)
    {
        const clampedRatio = Math.max(0.0, Math.min(1.0, desc.normalizedFill01));
        const segmentCount = desc.segmentCount ?? 4;
        const inactiveTint = desc.inactiveTint || [0.12, 0.20, 0.26, 0.85];
        for (let seg = 0; seg < segmentCount; seg++)
        {
            const a0  = (desc.originAngleDeg + seg * desc.stepAngleDeg) * kDegToRad;
            const lit = (clampedRatio * segmentCount > seg + 0.15);
            const col = lit ? desc.activeTint : inactiveTint;
            GaugeComponents.appendCircularArc(buf, {
                centerX: desc.centerX,
                centerY: desc.centerY,
                innerRadiusPx: desc.innerRadiusPx,
                outerRadiusPx: desc.outerRadiusPx,
                startAngleRad: a0,
                sweepAngleRad: desc.segmentSweepDeg * kDegToRad,
                haloRadiusPx: lit ? 4.0 : 0.0,
                startColor: col,
                endColor: col,
            });
        }
    },

    appendAdjacentGearRow(buf, typeface, activeGear, cx, cy, activeTint, adjacentTint)
    {
        let prevG = "";
        const curG = this.formatTransmissionGearLabel(activeGear);
        let nextG = "";
        if (activeGear === 0) { prevG = "R"; nextG = "1"; }
        else if (activeGear < 0) { nextG = "N"; }
        else
        {
            prevG = this.formatTransmissionGearLabel(activeGear - 1);
            if (activeGear < 8) nextG = this.formatTransmissionGearLabel(activeGear + 1);
        }
        if (prevG) GaugeComponents.appendText(buf, typeface, prevG, cx - 38.0, cy + 2.0, 18.0, adjacentTint, "center", 0.0, 0.0, 0.0, [0, 0, 0, 0], 0.72);
        GaugeComponents.appendText(buf, typeface, curG, cx, cy, 34.0, activeTint, "center", 0.0, 0.04, 0.0, [0, 0, 0, 0], 0.72);
        if (nextG) GaugeComponents.appendText(buf, typeface, nextG, cx + 38.0, cy + 2.0, 18.0, adjacentTint, "center", 0.0, 0.0, 0.0, [0, 0, 0, 0], 0.72);
    },

    appendConcentricSportDial(buf, typeface, desc)
    {
        const dialCx     = desc.centerX;
        const dialCy     = desc.centerY;
        const sportCoral = desc.accentTint || [0.95, 0.31, 0.21, 1.0];

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: dialCx, centerY: dialCy, widthPx: 464.0, heightPx: 464.0,
            cornerRadiusPx: 232.0, gradientMode: 3.0,
            primaryColor: [0.125, 0.155, 0.192, 0.65], secondaryColor: [0.050, 0.058, 0.072, 0.0],
        });

        GaugeComponents.appendCircularArc(buf, {
            centerX: dialCx, centerY: dialCy, innerRadiusPx: 216.0, outerRadiusPx: 218.0,
            startAngleRad: 142.0 * kDegToRad, sweepAngleRad: 256.0 * kDegToRad,
            startColor: [0.25, 0.31, 0.38, 0.80], endColor: [0.25, 0.31, 0.38, 0.80],
        });
        for (const endDeg of [142.0, 398.0])
        {
            const rad = endDeg * kDegToRad;
            GaugeComponents.appendOrientedBar(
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
            GaugeComponents.appendOrientedBar(
                buf,
                dialCx + Math.cos(rad) * 158.0, dialCy + Math.sin(rad) * 158.0,
                dialCx + Math.cos(rad) * 172.5, dialCy + Math.sin(rad) * 172.5,
                2.4, slateRing, 0.8);
        }

        GaugeComponents.appendCircularArc(buf, {
            centerX: dialCx, centerY: dialCy, innerRadiusPx: 175.0, outerRadiusPx: 194.0,
            startAngleRad: 114.0 * kDegToRad, sweepAngleRad: 21.0 * kDegToRad,
            startColor: [0.45, 0.54, 0.62, 0.92], endColor: [0.49, 0.58, 0.66, 0.95],
        });

        const maxRpm    = Math.max(1000.0, desc.maximumRpm);
        const rpmEff    = Math.max(0.0, Math.min(1.0, (desc.smoothedRpm - 750.0) / Math.max(1000.0, maxRpm - 750.0)));
        const startRad  = 135.5 * kDegToRad;
        const sweepRad  = 268.5 * kDegToRad;
        const needleRad = startRad + sweepRad * rpmEff;

        if (rpmEff > 0.012)
        {
            GaugeComponents.appendCircularArc(buf, {
                centerX: dialCx, centerY: dialCy, innerRadiusPx: 166.5, outerRadiusPx: 174.0,
                startAngleRad: startRad, sweepAngleRad: sweepRad * rpmEff, haloRadiusPx: 6.0,
                startColor: [0.56, 0.72, 0.86, 0.92], endColor: sportCoral,
            });
        }

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: dialCx, centerY: dialCy - 157.0, widthPx: 4.2, heightPx: 4.2,
            cornerRadiusPx: 2.1, primaryColor: sportCoral, secondaryColor: sportCoral,
        });
        GaugeComponents.appendText(
            buf, typeface, this.resolveDriveProfileTitle(desc.driveProfile),
            dialCx, dialCy - 134.0, 21.0, sportCoral, "center", 1.0, 0.03, 0.28, sportCoral, 0.72);

        const brkTint = [0.22, 0.27, 0.33, 0.88];
        GaugeComponents.appendOrientedBar(buf, dialCx - 58.0, dialCy - 86.0, dialCx + 58.0, dialCy - 86.0, 1.5, brkTint, 0.5);
        GaugeComponents.appendOrientedBar(buf, dialCx - 58.0, dialCy - 86.0, dialCx - 58.0, dialCy - 79.0, 1.5, brkTint, 0.5);
        GaugeComponents.appendOrientedBar(buf, dialCx + 58.0, dialCy - 86.0, dialCx + 58.0, dialCy - 79.0, 1.5, brkTint, 0.5);

        GaugeComponents.appendOrientedBar(buf, dialCx - 58.0, dialCy + 70.0, dialCx + 58.0, dialCy + 70.0, 1.5, brkTint, 0.5);
        GaugeComponents.appendOrientedBar(buf, dialCx - 58.0, dialCy + 63.0, dialCx - 58.0, dialCy + 70.0, 1.5, brkTint, 0.5);
        GaugeComponents.appendOrientedBar(buf, dialCx + 58.0, dialCy + 63.0, dialCx + 58.0, dialCy + 70.0, 1.5, brkTint, 0.5);

        GaugeComponents.appendOrientedBar(buf, dialCx - 142.0, dialCy - 2.0, dialCx - 86.0, dialCy - 2.0, 1.5, brkTint, 0.5);
        GaugeComponents.appendOrientedBar(buf, dialCx + 86.0, dialCy - 2.0, dialCx + 142.0, dialCy - 2.0, 1.5, brkTint, 0.5);

        GaugeComponents.appendText(
            buf, typeface, String(Math.max(0, Math.round(desc.smoothedSpeedKph))),
            dialCx, dialCy - 16.0, 96.0, [0.98, 0.99, 1.0, 1.0],
            "center", 1.5, 0.038, 0.16, [0.75, 0.86, 0.98, 0.5], 0.66);
        GaugeComponents.appendText(
            buf, typeface, "km/h",
            dialCx, dialCy + 46.0, 17.5, [0.84, 0.88, 0.93, 0.94],
            "center", 1.8, 0.0, 0.0, [0, 0, 0, 0], 0.82);

        this.appendAdjacentGearRow(
            buf, typeface, desc.activeGear, dialCx, dialCy + 143.0,
            [0.98, 0.99, 1.0, 1.0], [0.34, 0.40, 0.47, 0.88]);

        GaugeComponents.appendTaperedNeedle(buf, {
            centerX: dialCx, centerY: dialCy, angleRad: needleRad,
            innerStartRadiusPx: 130.0, tipRadiusPx: 205.0,
            rootHalfWidthPx: 3.4, tipHalfWidthPx: 2.2, bossRadiusPx: 0.0,
            needleColor: sportCoral, trailColor: [sportCoral[0], sportCoral[1], sportCoral[2], 0.0],
        });
    },

    appendLateralLoadTarget(buf, typeface, desc)
    {
        const gCx        = desc.centerX;
        const gCy        = desc.centerY;
        const outerGR    = desc.outerRadiusPx;
        const sportCoral = desc.accentTint || [0.95, 0.31, 0.21, 1.0];

        GaugeComponents.appendText(
            buf, typeface, "G METER", desc.titleAnchorX, desc.titleCenterY, 27.0,
            [0.96, 0.98, 1.0, 1.0], "left", 2.2, 0.025, 0.0, [0, 0, 0, 0], 0.75);

        for (const r of [outerGR, outerGR * 0.67, outerGR * 0.34])
        {
            GaugeComponents.appendCircularArc(buf, {
                centerX: gCx, centerY: gCy, innerRadiusPx: r - 0.7, outerRadiusPx: r + 0.7,
                startAngleRad: 0.0, sweepAngleRad: 6.2830,
                startColor: [0.18, 0.22, 0.27, 0.88], endColor: [0.18, 0.22, 0.27, 0.88],
            });
        }
        const axisCol = [0.32, 0.38, 0.45, 0.88];
        GaugeComponents.appendOrientedBar(buf, gCx - outerGR - 12.0, gCy, gCx + outerGR + 12.0, gCy, 1.3, axisCol, 0.5);
        GaugeComponents.appendOrientedBar(buf, gCx, gCy - outerGR - 12.0, gCx, gCy + outerGR + 12.0, 1.3, axisCol, 0.5);

        const fmtComma1 = (v) => {
            const tenths = Math.max(0, Math.min(99, Math.round(Math.abs(v) * 10)));
            return `${Math.floor(tenths / 10)},${tenths % 10}`;
        };
        const dimG = [0.43, 0.49, 0.56, 0.92];
        GaugeComponents.appendText(buf, typeface, fmtComma1(Math.max(0.0, -desc.smoothedLongitudinalG)), gCx, gCy - outerGR - 28.0, 17.5, dimG, "center", 0.6, 0.0, 0.0, [0, 0, 0, 0], 0.76);
        GaugeComponents.appendText(buf, typeface, fmtComma1(Math.max(0.0,  desc.smoothedLongitudinalG)), gCx, gCy + outerGR + 28.0, 17.5, dimG, "center", 0.6, 0.0, 0.0, [0, 0, 0, 0], 0.76);
        GaugeComponents.appendText(buf, typeface, fmtComma1(Math.max(0.0, -desc.smoothedLateralG)),      gCx - outerGR - 20.0, gCy, 17.5, dimG, "right",  0.6, 0.0, 0.0, [0, 0, 0, 0], 0.76);
        GaugeComponents.appendText(buf, typeface, fmtComma1(Math.max(0.0,  desc.smoothedLateralG)),      gCx + outerGR + 20.0, gCy, 17.5, dimG, "left",   0.6, 0.0, 0.0, [0, 0, 0, 0], 0.76);

        const puckX = gCx + Math.max(-1.5, Math.min(1.5, desc.smoothedLateralG)) * (outerGR / 1.5);
        const puckY = gCy - Math.max(-1.5, Math.min(1.5, desc.smoothedLongitudinalG)) * (outerGR / 1.5);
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

        const peakHund = Math.max(0, Math.min(999, Math.round(desc.peakCombinedG * 100)));
        const maxGStr  = `${Math.floor(peakHund / 100)},${String(peakHund % 100).padStart(2, "0")} G`;
        GaugeComponents.appendText(buf, typeface, "MAX", gCx - 38.0, desc.peakReadoutCenterY, 18.0, sportCoral, "right", 1.4, 0.025, 0.0, [0, 0, 0, 0], 0.76);
        GaugeComponents.appendText(buf, typeface, maxGStr, gCx - 22.0, desc.peakReadoutCenterY - 3.0, 27.5, [0.97, 0.98, 1.0, 1.0], "left", 1.6, 0.035, 0.0, [0, 0, 0, 0], 0.74);
    },

    appendVerticalIndicatorColumn(buf, desc)
    {
        const midIdx = 0.5 * Math.max(0, desc.totalCount - 1);
        for (let d = 0; d < desc.totalCount; d++)
        {
            const active = (d === desc.activeIndex);
            const col    = active ? [0.98, 0.99, 1.0, 1.0] : [0.36, 0.42, 0.48, 0.85];
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: desc.centerX,
                centerY: desc.centerY + (d - midIdx) * desc.verticalStepPx,
                widthPx: active ? 8.5 : 7.0,
                heightPx: active ? 8.5 : 7.0,
                cornerRadiusPx: 4.5,
                haloRadiusPx: active ? 4.0 : 0.0,
                primaryColor: col,
                secondaryColor: col,
            });
        }
    },

    evaluateCurvedRibbonRails(uRaw)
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
    },

    appendCurvedRibbonTachometer(buf, typeface, desc)
    {
        const rpmUnits    = Math.max(0.0, Math.min(7.0, desc.smoothedRpm / 1000.0));
        const orangeRail  = [0.90, 0.45, 0.17, 0.98];
        const dimRampRail = [0.36, 0.20, 0.10, 0.72];
        const greyCell    = [0.45, 0.47, 0.51, 0.90];

        for (let cell = 4; cell < 7; cell++)
        {
            const xl = 434.0 + (cell - 4) * 204.0 + 4.0;
            const xr = 434.0 + (cell - 3) * 204.0 - 4.0;
            GaugeComponents.appendOrientedBar(buf, xl, 48.0,  xr, 48.0,  1.6, greyCell, 0.5);
            GaugeComponents.appendOrientedBar(buf, xl, 156.0, xr, 156.0, 1.6, greyCell, 0.5);
            GaugeComponents.appendOrientedBar(buf, xl, 48.0,  xl, 156.0, 1.5, greyCell, 0.5);
            GaugeComponents.appendOrientedBar(buf, xr, 48.0,  xr, 156.0, 1.5, greyCell, 0.5);
        }

        if (rpmUnits > 0.04)
        {
            const curvedEnd = Math.min(rpmUnits, 4.0);
            const steps     = 24;
            for (let s = 0; s < steps; s++)
            {
                const u0 = curvedEnd * (s / steps);
                const u1 = curvedEnd * ((s + 1) / steps);
                if (u1 - u0 < 0.01) continue;
                const p0 = this.evaluateCurvedRibbonRails(u0);
                const p1 = this.evaluateCurvedRibbonRails(u1);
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
                const hw  = Math.max(2.0, (rpmUnits - 4.0) * 204.0);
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
            const b0       = band + 0.035;
            const b1       = band + 1.0 - 0.035;
            const subSteps = 6;
            for (let st = 0; st < subSteps; st++)
            {
                const u0   = b0 + (b1 - b0) * (st / subSteps);
                const u1   = b0 + (b1 - b0) * ((st + 1) / subSteps);
                const p0   = this.evaluateCurvedRibbonRails(u0);
                const p1   = this.evaluateCurvedRibbonRails(u1);
                const midU = 0.5 * (u0 + u1);
                if (midU <= rpmUnits)
                {
                    const w    = Math.max(0.26, Math.min(1.0, (midU - 0.2) / 2.8));
                    const pCol = [orangeRail[0] * w, orangeRail[1] * w, orangeRail[2] * w, 0.55 + 0.45 * w];
                    GaugeComponents.appendOrientedBar(buf, p0.tx, p0.ty, p1.tx, p1.ty, 1.6 + 1.1 * w, pCol, 1.0, 2.5 * w);
                    GaugeComponents.appendOrientedBar(buf, p0.bx, p0.by, p1.bx, p1.by, 1.6 + 1.1 * w, pCol, 1.0, 2.5 * w);
                }
                else if (band < 4)
                {
                    GaugeComponents.appendOrientedBar(buf, p0.tx, p0.ty, p1.tx, p1.ty, 1.5, dimRampRail, 0.6);
                    GaugeComponents.appendOrientedBar(buf, p0.bx, p0.by, p1.bx, p1.by, 1.5, dimRampRail, 0.6);
                }
            }
            const divU = band + 1.0;
            if (divU < 6.9 && divU < rpmUnits - 0.04)
            {
                const dp = this.evaluateCurvedRibbonRails(divU);
                GaugeComponents.appendOrientedBar(buf, dp.tx, dp.ty + 5.0, dp.bx, dp.by - 5.0, 2.2, [0.05, 0.04, 0.04, 0.88], 0.5);
            }
        }

        {
            const cp     = this.evaluateCurvedRibbonRails(rpmUnits);
            const midX   = 0.5 * (cp.tx + cp.bx);
            const midY   = 0.5 * (cp.ty + cp.by);
            const barLen = Math.hypot(cp.bx - cp.tx, cp.by - cp.ty);
            const barAng = Math.atan2(cp.by - cp.ty, cp.bx - cp.tx) - 0.5 * kPi;

            GaugeComponents.appendRoundedPanel(buf, {
                centerX: midX - 3.0, centerY: midY,
                widthPx: 26.0, heightPx: barLen + 10.0,
                cornerRadiusPx: 6.0, rotationRad: barAng, haloRadiusPx: 20.0,
                primaryColor: [1.0, 0.56, 0.16, 0.44], secondaryColor: [1.0, 0.56, 0.16, 0.44],
            });
            const hdx = -Math.cos(barAng) * 20.0;
            const hdy = -Math.sin(barAng) * 20.0;
            GaugeComponents.appendOrientedBar(buf, cp.tx + hdx, cp.ty + hdy, cp.tx + 4.0, cp.ty, 3.2, [1.0, 0.72, 0.32, 0.98], 1.0, 6.0);
            GaugeComponents.appendOrientedBar(buf, cp.bx + hdx, cp.by + hdy, cp.bx + 4.0, cp.by, 3.2, [1.0, 0.72, 0.32, 0.98], 1.0, 6.0);
            GaugeComponents.appendOrientedBar(buf, cp.tx, cp.ty, cp.bx, cp.by, 11.5, [1.0, 0.99, 0.96, 1.0], 1.6, 11.0);
        }

        for (let sc = 1; sc <= 7; sc++)
        {
            const sp = this.evaluateCurvedRibbonRails(sc);
            let nCol = [0.85, 0.87, 0.91, 0.96];
            if (sc === 1)      nCol = [0.30, 0.32, 0.36, 0.90];
            else if (sc === 2) nCol = [0.45, 0.48, 0.52, 0.92];
            else if (sc === 3) nCol = [0.66, 0.69, 0.74, 0.95];
            else if (sc === 7) nCol = [0.82, 0.18, 0.18, 1.00];
            GaugeComponents.appendText(
                buf, typeface, this.convertDigitsToChiseledCodes(String(sc)),
                sp.bx + (sc <= 3 ? -8.0 : 0.0), sp.by + (sc <= 2 ? 28.0 : 26.0),
                sc <= 2 ? 22.0 : 25.0, nCol, "center", 0.0, 0.01, 0.0, [0, 0, 0, 0], 1.04);
        }

        const flashOn = Boolean(desc.redlineAlertActive);
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 1146.0, centerY: 102.0, widthPx: 184.0, heightPx: 108.0,
            cornerRadiusPx: 1.5, borderThicknessPx: 2.0, dotMatrixPitchPx: 4.4,
            haloRadiusPx: flashOn ? 14.0 : 0.0,
            primaryColor: flashOn ? [0.78, 0.14, 0.16, 0.98] : [0.38, 0.07, 0.08, 0.96],
            secondaryColor: flashOn ? [1.00, 0.26, 0.24, 1.00] : [0.66, 0.13, 0.14, 0.98],
        });
        const roundedRpm = Math.max(0, Math.round(desc.smoothedRpm / 10.0) * 10);
        GaugeComponents.appendText(
            buf, typeface, this.convertDigitsToChiseledCodes(String(roundedRpm)),
            1224.0, 84.0, 36.0, [0.96, 0.97, 0.99, 1.0], "right", 2.8, -0.010, 0.0, [0, 0, 0, 0], 1.02);
        GaugeComponents.appendText(
            buf, typeface, "RPM", 1224.0, 130.0, 21.0, [0.88, 0.90, 0.94, 0.96], "right", 2.0, -0.010, 0.0, [0, 0, 0, 0], 1.06);
    },

    appendEllipticalProfileSelector(buf, typeface, desc)
    {
        const drumCx   = desc.centerX;
        const drumCy   = desc.centerY;
        const drumRx   = desc.radiusX;
        const drumRy   = desc.radiusY;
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
        const [upperM, mainM, lowerM] = drumTriplets[desc.driveProfile] || drumTriplets[1];
        GaugeComponents.appendOrientedBar(buf, drumCx - 24.0, drumCy - 48.0, drumCx - 15.0, drumCy - 48.0, 2.0, drumWire, 0.5);
        GaugeComponents.appendOrientedBar(buf, drumCx - 24.0, drumCy + 48.0, drumCx - 15.0, drumCy + 48.0, 2.0, drumWire, 0.5);
        GaugeComponents.appendText(buf, typeface, upperM, drumCx + 2.0, drumCy - 48.0, 22.0, [0.48, 0.50, 0.55, 0.90], "center", 0.0, -0.01, 0.0, [0, 0, 0, 0], 1.05);
        GaugeComponents.appendText(buf, typeface, lowerM, drumCx + 2.0, drumCy + 48.0, 22.0, [0.48, 0.50, 0.55, 0.90], "center", 0.0, -0.01, 0.0, [0, 0, 0, 0], 1.05);

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: drumCx + 2.0, centerY: drumCy, widthPx: 66.0, heightPx: 56.0,
            cornerRadiusPx: 11.0, borderThicknessPx: 2.2, dotMatrixPitchPx: 4.2, chamferCorners: true,
            primaryColor: [0.42, 0.20, 0.07, 0.96], secondaryColor: [0.82, 0.42, 0.16, 0.98],
        });
        GaugeComponents.appendText(buf, typeface, mainM, drumCx + 2.0, drumCy, 32.0, [0.98, 0.99, 1.0, 1.0], "center", 0.0, 0.03, 0.0, [0, 0, 0, 0], 1.08);
    },

    appendOctagonalGearGraphic(buf, activeGear, cx, cy, hw, hh, strokePx, color)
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
            GaugeComponents.appendOrientedBar(buf, x0 - ux * ext, y0 - uy * ext, x1 + ux * ext, y1 + uy * ext, strokePx, color, 2.2, 0.0);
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
    },

    appendOctagonalGearReadout(buf, typeface, desc)
    {
        const guideTint = [0.78, 0.81, 0.86, 0.94];
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 394.0, centerY: desc.guideLineY, widthPx: 5.5, heightPx: 5.5, cornerRadiusPx: 0.8,
            primaryColor: [0.96, 0.97, 0.99, 1.0], secondaryColor: [0.96, 0.97, 0.99, 1.0],
        });
        GaugeComponents.appendSegmentedMeter(buf, 468.0, desc.guideLineY, 134.0, 2.2, 24, 1.0, 3.2, 0.8, false, guideTint, guideTint);
        GaugeComponents.appendSegmentedMeter(buf, 822.0, desc.guideLineY, 152.0, 2.2, 27, 1.0, 3.2, 0.8, false, guideTint, guideTint);
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 906.0, centerY: desc.guideLineY, widthPx: 5.5, heightPx: 5.5, cornerRadiusPx: 0.8,
            primaryColor: [0.96, 0.97, 0.99, 1.0], secondaryColor: [0.96, 0.97, 0.99, 1.0],
        });

        if (typeface.customActive)
        {
            GaugeComponents.appendText(
                buf, typeface, this.formatTransmissionGearLabel(desc.activeGear),
                desc.centerX, desc.centerY, 168.0, [0.99, 0.99, 1.0, 1.0],
                "center", 0.0, 0.02, 0.0, [0, 0, 0, 0], 1.0);
        }
        else
        {
            this.appendOctagonalGearGraphic(buf, desc.activeGear, desc.centerX, desc.centerY, 66.0, 92.0, 21.5, [0.99, 0.99, 1.0, 1.0]);
        }
        GaugeComponents.appendText(buf, typeface, "GEAR", desc.centerX, desc.captionY, 24.0, [0.35, 0.37, 0.40, 0.92], "center", 7.5, -0.025, 0.0, [0, 0, 0, 0], 1.18);
    },

    appendLinearGearRow(buf, typeface, activeGear, originX, centerY, stepPx)
    {
        const prndm     = ["P", "R", "N", "D", "M"];
        const activeIdx = activeGear < 0 ? 1 : (activeGear === 0 ? 2 : 4);
        for (let i = 0; i < 5; i++)
        {
            const sel = (i === activeIdx);
            GaugeComponents.appendText(
                buf, typeface, prndm[i],
                originX + i * stepPx, centerY, sel ? 33.0 : 30.0,
                sel ? [0.99, 0.99, 1.0, 1.0] : [0.30, 0.32, 0.36, 0.90],
                "center", 0.0, sel ? 0.035 : -0.02, 0.0, [0, 0, 0, 0], 1.04);
        }
    },

    appendHorologicalMedallion(buf, typeface, desc)
    {
        const dialCx    = desc.centerX;
        const dialCy    = desc.centerY;
        const innerR    = desc.innerRadiusPx;
        const outerR    = desc.outerRadiusPx;
        const startRad  = 142.0 * kDegToRad;
        const fullSweep = 256.0 * kDegToRad;

        GaugeComponents.appendCircularArc(buf, {
            centerX: dialCx, centerY: dialCy, innerRadiusPx: outerR + 1.0, outerRadiusPx: outerR + 5.5,
            startAngleRad: 156.0 * kDegToRad, sweepAngleRad: 228.0 * kDegToRad,
            startColor: [0.09, 0.09, 0.11, 0.78], endColor: [0.07, 0.07, 0.09, 0.78],
        });

        GaugeComponents.appendCircularArc(buf, {
            centerX: dialCx, centerY: dialCy, innerRadiusPx: innerR, outerRadiusPx: outerR,
            startAngleRad: startRad, sweepAngleRad: fullSweep, filigreeMode: 1.0,
            startColor: [0.14, 0.17, 0.25, 0.98], endColor: [0.20, 0.24, 0.35, 0.98],
        });

        const speedSweep01 = desc.smoothedSpeedKph / 240.0;
        const rpmIdleSweep = (desc.smoothedSpeedKph < 4.0) ? ((desc.smoothedRpm - 750.0) / 7200.0) : 0.0;
        const activeFrac   = Math.max(0.015, Math.min(1.0, Math.max(speedSweep01, rpmIdleSweep)));
        const activeSweep  = fullSweep * activeFrac;
        const needleRad    = startRad + activeSweep;

        GaugeComponents.appendCircularArc(buf, {
            centerX: dialCx, centerY: dialCy, innerRadiusPx: innerR, outerRadiusPx: outerR,
            startAngleRad: startRad, sweepAngleRad: activeSweep, filigreeMode: 2.0,
            startColor: [0.66, 0.52, 0.35, 1.0], endColor: [1.00, 0.90, 0.74, 1.0],
        });

        GaugeComponents.appendCircularArc(buf, {
            centerX: dialCx, centerY: dialCy, innerRadiusPx: outerR + 1.5, outerRadiusPx: outerR + 4.5,
            startAngleRad: startRad + 10.0 * kDegToRad, sweepAngleRad: Math.max(0.02, activeSweep - 10.0 * kDegToRad),
            haloRadiusPx: 5.5,
            startColor: [0.52, 0.41, 0.27, 0.45], endColor: [1.00, 0.99, 0.96, 1.0],
        });

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: dialCx, centerY: dialCy, widthPx: innerR * 2.0 + 2.0, heightPx: innerR * 2.0 + 2.0,
            cornerRadiusPx: innerR + 1.0, gradientMode: 3.0,
            primaryColor: [0.035, 0.030, 0.032, 1.0], secondaryColor: [0.012, 0.010, 0.014, 1.0],
        });
        GaugeComponents.appendOrientedBar(
            buf,
            dialCx + Math.cos(needleRad) * (innerR - 16.0),
            dialCy + Math.sin(needleRad) * (innerR - 16.0),
            dialCx + Math.cos(needleRad) * (outerR + 4.2),
            dialCy + Math.sin(needleRad) * (outerR + 4.2),
            3.2, [1.00, 0.99, 0.96, 1.0], 1.2, 7.0);

        const spdStr = String(Math.max(0, Math.round(desc.smoothedSpeedKph)));
        GaugeComponents.appendText(
            buf, typeface, spdStr, dialCx, dialCy - 18.0, 88.0,
            [0.94, 0.88, 0.78, 0.98], "center", 7.5, -0.175, 0.08, [0.88, 0.72, 0.48, 0.35], 0.93);
        GaugeComponents.appendText(
            buf, typeface, "km/h", dialCx, dialCy + 52.0, 16.5,
            [0.52, 0.44, 0.34, 0.92], "center", 2.8, -0.075, 0.0, [0, 0, 0, 0], 0.96);
    },

    appendNeonRadarDial(buf, desc)
    {
        const cx           = desc.centerX;
        const dialCy       = desc.centerY;
        const activeFrac01 = desc.normalizedSweep01;
        const redlineTail  = Boolean(desc.enableRedlineSector);
        const startRad     = 140.0 * kDegToRad;
        const fullSweep    = 260.0 * kDegToRad;
        const cobaltNeon   = [0.08, 0.52, 1.00, 1.0];
        const crimsonNeon  = [0.90, 0.15, 0.30, 1.0];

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
        GaugeComponents.appendOrientedBar(
            buf,
            cx + Math.cos(needleAng) * 73.0, dialCy + Math.sin(needleAng) * 73.0,
            cx + Math.cos(needleAng) * 176.5, dialCy + Math.sin(needleAng) * 176.5,
            2.8, [0.95, 0.99, 1.00, 1.0], 1.0, 6.5);

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: cx, centerY: dialCy, widthPx: 148.0, heightPx: 148.0,
            cornerRadiusPx: 74.0, borderThicknessPx: 6.0,
            primaryColor: [0.038, 0.062, 0.095, 1.0], secondaryColor: [0.068, 0.105, 0.155, 0.96],
        });
    },

    appendCurvedGearArc(buf, typeface, cx, cy, activeGear)
    {
        const cyanElectric = [0.16, 0.88, 1.00, 1.0];
        const prndLabels   = ["P", "R", "N", "D"];
        const activePrnd   = (activeGear < 0) ? 1 : (activeGear === 0 ? 2 : 3);
        for (let slot = 0; slot < 4; slot++)
        {
            const slotCenterDeg = 115.5 - slot * 17.0;
            const slotStartRad  = (slotCenterDeg - 7.0) * kDegToRad;
            const slotMidRad    = slotCenterDeg * kDegToRad;
            const selected      = (slot === activePrnd);
            const col           = selected ? cyanElectric : [0.14, 0.22, 0.30, 0.88];
            GaugeComponents.appendCircularArc(buf, {
                centerX: cx, centerY: cy, innerRadiusPx: 148.0, outerRadiusPx: 155.5,
                startAngleRad: slotStartRad, sweepAngleRad: 14.0 * kDegToRad, haloRadiusPx: selected ? 5.0 : 0.0,
                startColor: col, endColor: col,
            });
            GaugeComponents.appendText(
                buf, typeface, prndLabels[slot],
                cx + Math.cos(slotMidRad) * 133.0, cy + Math.sin(slotMidRad) * 133.0, 12.5,
                selected ? cyanElectric : [0.28, 0.36, 0.46, 0.88],
                "center", 0.0, selected ? 0.025 : 0.0, 0.0, [0, 0, 0, 0], 0.88);
        }
    },

    appendDirectionalHeaderStrip(buf, typeface, desc)
    {
        const turnLit  = [0.14, 0.92, 0.52, 1.0];
        const turnIdle = [0.16, 0.30, 0.30, 0.78];

        GaugeComponents.appendOrientedBar(buf, desc.centerX - 216.0, desc.centerY, desc.centerX - 203.0, desc.centerY, 6.0, desc.leftTurnLit ? turnLit : turnIdle, 1.0);
        GaugeComponents.appendChevronSignal(buf, desc.centerX - 219.0, desc.centerY, 7.5, 2.4, 4.8, kPi, desc.leftTurnLit ? 5.0 : 0.0, desc.leftTurnLit ? turnLit : turnIdle);

        GaugeComponents.appendOrientedBar(buf, desc.centerX + 203.0, desc.centerY, desc.centerX + 216.0, desc.centerY, 2.0, desc.rightTurnLit ? turnLit : turnIdle, 0.8);
        GaugeComponents.appendChevronSignal(buf, desc.centerX + 219.0, desc.centerY, 7.5, 1.8, 4.8, 0.0, desc.rightTurnLit ? 5.0 : 0.0, desc.rightTurnLit ? turnLit : turnIdle);

        GaugeComponents.appendText(
            buf, typeface, desc.statusHeadline,
            desc.centerX, desc.centerY, 13.0, [0.58, 0.68, 0.78, 0.94], "center", 0.9, -0.008, 0.0, [0, 0, 0, 0], 0.92);
        GaugeComponents.appendQuadraticBezier(buf, desc.centerX + 56.0, desc.centerY + 3.0, desc.centerX + 63.0, desc.centerY - 7.0, desc.centerX + 71.0, desc.centerY + 3.0, 1.1, [0.58, 0.68, 0.78, 0.9], [0.58, 0.68, 0.78, 0.9]);
        GaugeComponents.appendOrientedBar(buf, desc.centerX + 56.0, desc.centerY + 3.5, desc.centerX + 71.0, desc.centerY + 3.5, 1.4, [0.58, 0.68, 0.78, 0.9], 0.5);
    },

    appendFrontCoupeGraphic(buf, carCx, carCy)
    {
        const holoCyan     = [0.22, 0.76, 0.98, 0.92];
        const holoSoft     = [0.12, 0.44, 0.72, 0.68];
        const roadLineCol  = [0.08, 0.26, 0.46, 0.55];
        const cyanElectric = [0.16, 0.88, 1.00, 1.0];

        GaugeComponents.appendOrientedBar(buf, carCx - 146.0, carCy + 134.0, carCx - 66.0, carCy + 18.0, 2.0, roadLineCol, 0.8);
        GaugeComponents.appendOrientedBar(buf, carCx + 146.0, carCy + 134.0, carCx + 66.0, carCy + 18.0, 2.0, roadLineCol, 0.8);
        GaugeComponents.appendQuadraticBezier(buf, carCx - 196.0, carCy + 168.0, carCx, carCy + 142.0, carCx + 196.0, carCy + 168.0, 1.2, [0.08, 0.34, 0.58, 0.25], [0.16, 0.62, 0.92, 0.55]);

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
        GaugeComponents.appendOrientedBar(buf, carCx - 48.0, carCy - 7.0, carCx - 30.0, carCy + 5.0, 1.2, holoSoft, 0.5);
        GaugeComponents.appendOrientedBar(buf, carCx + 48.0, carCy - 7.0, carCx + 30.0, carCy + 5.0, 1.2, holoSoft, 0.5);
        GaugeComponents.appendOrientedBar(buf, carCx - 74.0, carCy - 6.0, carCx + 74.0, carCy - 6.0, 1.4, holoCyan, 0.6);

        GaugeComponents.appendOrientedBar(buf, carCx - 80.0, carCy - 13.0, carCx - 64.0, carCy - 10.0, 4.0, holoCyan, 2.0);
        GaugeComponents.appendOrientedBar(buf, carCx + 64.0, carCy - 10.0, carCx + 80.0, carCy - 13.0, 4.0, holoCyan, 2.0);

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: carCx, centerY: carCy + 19.0, widthPx: 68.0, heightPx: 25.0,
            cornerRadiusPx: 6.0, borderThicknessPx: 1.6, chamferCorners: true,
            primaryColor: [0.03, 0.07, 0.12, 0.96], secondaryColor: holoCyan,
        });
        for (let slat = -1; slat <= 1; slat++)
        {
            const sy = carCy + 19.0 + slat * 6.0;
            GaugeComponents.appendOrientedBar(buf, carCx - 28.0, sy, carCx + 28.0, sy, 1.1, holoSoft, 0.4);
        }
        for (const side of [-1.0, 1.0])
        {
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: carCx + side * 60.0, centerY: carCy + 24.0, widthPx: 32.0, heightPx: 13.0,
                cornerRadiusPx: 4.0, borderThicknessPx: 1.2, chamferCorners: true,
                primaryColor: [0.03, 0.06, 0.10, 0.92], secondaryColor: holoSoft,
            });
        }
        GaugeComponents.appendOrientedBar(buf, carCx - 78.0, carCy + 36.0, carCx + 78.0, carCy + 36.0, 1.8, holoCyan, 0.8);

        for (const side of [-1.0, 1.0])
        {
            const hx = carCx + side * 58.0;
            const hy = carCy + 8.0;
            GaugeComponents.appendOrientedBar(buf, hx - side * 14.0, hy - 3.5, hx + side * 16.0, hy - 6.0, 1.8, cyanElectric, 0.8, 4.0);
            GaugeComponents.appendOrientedBar(buf, hx - 28.0, hy, hx + 28.0, hy, 2.2, [0.24, 0.88, 1.0, 0.85], 1.0, 10.0);
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: hx, centerY: hy, widthPx: 20.0, heightPx: 9.0,
                cornerRadiusPx: 4.5, haloRadiusPx: 16.0,
                primaryColor: [0.96, 0.99, 1.00, 1.0], secondaryColor: cyanElectric,
            });
        }
    },

    appendIsoTelltaleStrip(buf, typeface, originX, centerY, stepPx)
    {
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
            const tx = originX + tIdx * stepPx;
            GaugeComponents.appendComplicationGlyph(buf, 28, tx, centerY, 32.0, 32.0, L.col, L.col, 0.0, L.glow, L.kind, L.sub);
            if (L.txt)
            {
                GaugeComponents.appendText(buf, typeface, L.txt, tx, centerY + 0.5, 6.2, L.col, "center", 0.4);
            }
        }
    },
};
