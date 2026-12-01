/*============================================================================================================================================
                                                DASHBOARDWIDGETOVERLAYENCODER.JS
============================================================================================================================================*/
// 🧩 Modular GPU encoder for Physical 3D Dashboard Surface 4: Watch-Ultra Complications, Bento Cards & 1-5s Self-Destructing Popups

import { GaugeComponents } from "../Runtime/ModularGaugeComponents.js";

const kPi       = Math.PI;
const kDegToRad = Math.PI / 180.0;

export const WidgetLayoutMode = Object.freeze({
    CircularComplications:    0,
    HorologicalComplications: 1,
    BentoTelemetryCards:      2,
    HybridDriverDock:         3,
    TransientPopupsOnly:      4,
    Hidden:                   5,
});

export const DashboardPopupKind = Object.freeze({
    FuelLowWarning:        0,
    CrewChatMessage:       1,
    HazardProximityAlert:  2,
    TirePressureWarning:   3,
    EmergencySosReady:     4,
    RangeForecastAdvisory: 5,
});

function clamp01(v)
{
    return Math.max(0.0, Math.min(1.0, v));
}

function smoothStep01(t)
{
    const c = clamp01(t);
    return c * c * (3.0 - 2.0 * c);
}

function lerpRgba(a, b, t)
{
    const c = clamp01(t);
    return [
        a[0] + (b[0] - a[0]) * c,
        a[1] + (b[1] - a[1]) * c,
        a[2] + (b[2] - a[2]) * c,
        a[3] + (b[3] - a[3]) * c,
    ];
}

function appendLineCapsule(buf, ax, ay, bx, by, thicknessPx, tint, haloPx = 0.0)
{
    const dx  = bx - ax;
    const dy  = by - ay;
    const len = Math.hypot(dx, dy);
    if (len < 0.2) return;

    GaugeComponents.appendRoundedPanel(buf, {
        centerX: 0.5 * (ax + bx),
        centerY: 0.5 * (ay + by),
        widthPx: len + thicknessPx,
        heightPx: thicknessPx,
        rotationRad: Math.atan2(dy, dx),
        cornerRadiusPx: 0.5 * thicknessPx,
        haloRadiusPx: haloPx,
        primaryColor: tint,
        secondaryColor: tint,
    });
}

//------------------------------------------------------------------------------------------------------------------------
//                                  8 PRECISION WATCH-ULTRA AUTOMOTIVE COMPLICATIONS
//------------------------------------------------------------------------------------------------------------------------

function appendLiquidFuelComplication(buf, typeface, cx, cy, radius, reading, compactLiterScale = false)
{
    const fuel01  = clamp01(reading.fuelLevel01 ?? 0.68);
    const liters  = compactLiterScale ? (0.4 + fuel01 * 1.4) : (fuel01 * 62.0);
    const fluid01 = compactLiterScale ? Math.max(0.14, Math.min(0.52, fuel01 * 0.64)) : fuel01;

    GaugeComponents.appendComplicationGlyph(
        buf, 1, cx, cy, radius * 2.0, radius * 2.0,
        [1, 1, 1, 1], [1, 1, 1, 1], 0.0, fluid01, reading.elapsedSeconds * 2.2
    );

    const dropTint = fuel01 <= 0.16 ? [1.0, 0.68, 0.24, 1.0] : [0.98, 0.99, 1.0, 1.0];
    GaugeComponents.appendComplicationGlyph(
        buf, 2, cx, cy - radius * 0.52, radius * 0.34, radius * 0.36, dropTint
    );

    GaugeComponents.appendText(
        buf, typeface, `${liters.toFixed(1)}L`, cx, cy - radius * (compactLiterScale ? 0.04 : -0.04), radius * 0.35,
        [1, 1, 1, 1], "center", 1.4, 0.04, 0.45, [0.02, 0.08, 0.14, 0.95], 1.00
    );
}

function appendDarkComplicationBase(
    buf, cx, cy, radius,
    fillColor = [0.055, 0.060, 0.072, 0.98],
    rimColor  = [0.16,  0.18,  0.22,  0.72]
)
{
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx,
        centerY: cy,
        widthPx: radius * 1.94,
        heightPx: radius * 1.94,
        cornerRadiusPx: radius * 0.97,
        borderThicknessPx: 1.2,
        primaryColor: fillColor,
        secondaryColor: rimColor,
    });
}

function appendWorldTimerRomanComplication(buf, typeface, cx, cy, radius, reading)
{
    for (let i = 0; i < 60; i++)
    {
        const ang   = i * 6.0 * kDegToRad - 0.5 * kPi;
        const major = (i % 5 === 0);
        const r0    = radius * (major ? 0.78 : 0.83);
        const r1    = radius * 0.92;
        appendLineCapsule(
            buf,
            cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0,
            cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1,
            major ? 1.85 : 1.15,
            major ? [0.97, 0.98, 1.00, 0.98] : [0.72, 0.75, 0.82, 0.86]
        );
    }

    GaugeComponents.appendText(buf, typeface, "LON", cx, cy - radius * 0.52, radius * 0.21, [0.92, 0.94, 0.98, 0.96], "center", 0.7, 0.03, 0.0, [0, 0, 0, 0], 0.96);
    GaugeComponents.appendText(buf, typeface, "III", cx + radius * 0.54, cy, radius * 0.22, [0.98, 0.99, 1.00, 0.98], "center", 0.8, 0.02, 0.0, [0, 0, 0, 0], 0.96);
    GaugeComponents.appendText(buf, typeface, "VI",  cx, cy + radius * 0.54, radius * 0.22, [0.98, 0.99, 1.00, 0.98], "center", 0.8, 0.02, 0.0, [0, 0, 0, 0], 0.96);
    GaugeComponents.appendText(buf, typeface, "IX",  cx - radius * 0.54, cy, radius * 0.22, [0.98, 0.99, 1.00, 0.98], "center", 0.8, 0.02, 0.0, [0, 0, 0, 0], 0.96);

    const elapsedMin = (reading.elapsedSeconds ?? 0.0) * 0.05;
    const hourAng    = -2.35 + elapsedMin * 0.0833;
    const minAng     =  2.32 + elapsedMin;
    const goldTint   = [0.95, 0.70, 0.20, 1.0];

    appendLineCapsule(buf, cx, cy, cx + Math.cos(hourAng) * radius * 0.48, cy + Math.sin(hourAng) * radius * 0.48, radius * 0.090, goldTint, 1.5);
    appendLineCapsule(buf, cx, cy, cx + Math.cos(minAng)  * radius * 0.78, cy + Math.sin(minAng)  * radius * 0.78, radius * 0.072, goldTint, 1.5);

    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: cy, widthPx: radius * 0.24, heightPx: radius * 0.24,
        cornerRadiusPx: radius * 0.12, primaryColor: goldTint, secondaryColor: goldTint,
    });
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: cy, widthPx: radius * 0.11, heightPx: radius * 0.11,
        cornerRadiusPx: radius * 0.055, primaryColor: [0.03, 0.03, 0.04, 1.0], secondaryColor: [0.03, 0.03, 0.04, 1.0],
    });
}

function appendDualCrescentSplitComplication(buf, typeface, cx, cy, radius, reading)
{
    const fuel01 = clamp01(reading.fuelLevel01 ?? 0.5714);
    const throt  = clamp01(reading.throttle01 ?? 0.0);
    const brake  = clamp01(reading.brake01 ?? 0.0);
    const top01  = Math.max(0.18, Math.min(0.96, 0.69 + 0.12 * (fuel01 - 0.5714)));
    const bot01  = Math.max(0.22, Math.min(0.98, 0.81 - 0.16 * throt + 0.10 * brake));

    GaugeComponents.appendText(buf, typeface, `${Math.round(top01 * 100)}%`, cx, cy - radius * 0.56, radius * 0.29, [0.98, 0.99, 1.0, 1.0], "center", 1.0, 0.025, 0.0, [0, 0, 0, 0], 0.98);
    GaugeComponents.appendText(buf, typeface, `${Math.round(bot01 * 100)}%`, cx, cy + radius * 0.56, radius * 0.29, [0.98, 0.99, 1.0, 1.0], "center", 1.0, 0.025, 0.0, [0, 0, 0, 0], 0.98);

    const spanA = kPi - 0.56;
    const upCy  = cy - radius * 0.57;
    const inR   = radius * 0.40;
    const outR  = radius * 0.54;
    const meanR = 0.5 * (inR + outR);

    GaugeComponents.appendCircularArc(buf, {
        centerX: cx, centerY: upCy, innerRadiusPx: inR, outerRadiusPx: outR,
        startAngleRad: 0.28, sweepAngleRad: spanA, roundCaps: true,
        startColor: [0.20, 0.26, 0.28, 0.96], endColor: [0.20, 0.26, 0.28, 0.96],
    });
    GaugeComponents.appendCircularArc(buf, {
        centerX: cx, centerY: upCy, innerRadiusPx: inR, outerRadiusPx: outR,
        startAngleRad: 0.28, sweepAngleRad: spanA * top01, roundCaps: true,
        startColor: [0.34, 0.96, 0.78, 1.0], endColor: [0.48, 0.99, 0.86, 1.0],
    });

    const beadAng = 0.28 + spanA * top01;
    const bx      = cx + Math.cos(beadAng) * meanR;
    const by      = upCy + Math.sin(beadAng) * meanR;
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: bx, centerY: by, widthPx: radius * 0.20, heightPx: radius * 0.20,
        cornerRadiusPx: radius * 0.10, primaryColor: [0.03, 0.03, 0.04, 1.0], secondaryColor: [0.03, 0.03, 0.04, 1.0],
    });
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: bx, centerY: by, widthPx: radius * 0.13, heightPx: radius * 0.13,
        cornerRadiusPx: radius * 0.065, primaryColor: [0.44, 0.98, 0.84, 1.0], secondaryColor: [0.44, 0.98, 0.84, 1.0],
    });

    const loCy = cy + radius * 0.57;
    GaugeComponents.appendCircularArc(buf, {
        centerX: cx, centerY: loCy, innerRadiusPx: inR, outerRadiusPx: outR,
        startAngleRad: kPi + 0.28, sweepAngleRad: spanA, roundCaps: true,
        startColor: [0.22, 0.26, 0.18, 0.96], endColor: [0.22, 0.26, 0.18, 0.96],
    });
    GaugeComponents.appendCircularArc(buf, {
        centerX: cx, centerY: loCy, innerRadiusPx: inR, outerRadiusPx: outR,
        startAngleRad: kPi + 0.28, sweepAngleRad: spanA * bot01, roundCaps: true,
        startColor: [0.72, 0.96, 0.24, 1.0], endColor: [0.88, 0.99, 0.36, 1.0],
    });

    const loBeadA = kPi + 0.28 + spanA * bot01;
    const lbx     = cx + Math.cos(loBeadA) * meanR;
    const lby     = loCy + Math.sin(loBeadA) * meanR;
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: lbx, centerY: lby, widthPx: radius * 0.20, heightPx: radius * 0.20,
        cornerRadiusPx: radius * 0.10, primaryColor: [0.03, 0.03, 0.04, 1.0], secondaryColor: [0.03, 0.03, 0.04, 1.0],
    });
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: lbx, centerY: lby, widthPx: radius * 0.13, heightPx: radius * 0.13,
        cornerRadiusPx: radius * 0.065, primaryColor: [0.88, 0.98, 0.28, 1.0], secondaryColor: [0.88, 0.98, 0.28, 1.0],
    });
}

function appendSegmentedDurationComplication(buf, typeface, cx, cy, radius, reading)
{
    appendDarkComplicationBase(buf, cx, cy, radius);

    GaugeComponents.appendCircularArc(buf, {
        centerX: cx, centerY: cy, innerRadiusPx: radius * 0.76, outerRadiusPx: radius * 0.93,
        startAngleRad: 0.0, sweepAngleRad: 2.0 * kPi,
        startColor: [0.12, 0.13, 0.16, 0.98], endColor: [0.12, 0.13, 0.16, 0.98],
    });

    const spanDeg = [18.0, 14.0, 22.0, 13.0, 20.0, 14.0, 18.0, 13.0];
    const palette = [
        [0.36, 0.76, 0.99, 1.0],
        [0.26, 0.44, 0.92, 1.0],
        [0.48, 0.84, 1.00, 1.0],
        [0.24, 0.32, 0.82, 1.0],
        [0.34, 0.68, 0.98, 1.0],
        [0.48, 0.86, 1.00, 1.0],
        [0.28, 0.56, 0.96, 1.0],
        [0.44, 0.82, 0.99, 1.0],
    ];

    let cursorDeg = -96.0;
    for (let s = 0; s < 8; s++)
    {
        GaugeComponents.appendCircularArc(buf, {
            centerX: cx, centerY: cy, innerRadiusPx: radius * 0.77, outerRadiusPx: radius * 0.92,
            startAngleRad: (cursorDeg + 1.1) * kDegToRad, sweepAngleRad: (spanDeg[s] - 2.2) * kDegToRad,
            roundCaps: false, startColor: palette[s], endColor: palette[s],
        });
        cursorDeg += spanDeg[s];
    }

    for (let t = 0; t < 48; t++)
    {
        const ang = t * 7.5 * kDegToRad - 0.5 * kPi;
        appendLineCapsule(
            buf,
            cx + Math.cos(ang) * radius * 0.62, cy + Math.sin(ang) * radius * 0.62,
            cx + Math.cos(ang) * radius * 0.69, cy + Math.sin(ang) * radius * 0.69,
            1.15, [0.42, 0.46, 0.54, 0.84]
        );
    }

    const estKm    = reading.estimatedRangeKm ?? 344.0;
    const totalMin = Math.max(45, Math.round(estKm * 1.44));
    const hrs      = Math.floor(totalMin / 60);
    const mins     = String(totalMin % 60).padStart(2, "0");

    GaugeComponents.appendText(buf, typeface, `${hrs}h`,   cx, cy - radius * 0.14, radius * 0.31, [0.72, 0.94, 1.00, 1.0], "center", 1.1, 0.025, 0.0, [0, 0, 0, 0], 0.98);
    GaugeComponents.appendText(buf, typeface, `${mins}m`, cx, cy + radius * 0.20, radius * 0.25, [0.64, 0.72, 0.82, 0.96], "center", 0.8, 0.025, 0.0, [0, 0, 0, 0], 0.96);
}

function appendBiometricHeartComplication(buf, typeface, cx, cy, radius, reading)
{
    GaugeComponents.appendComplicationGlyph(buf, 18, cx, cy, radius * 2.0, radius * 2.0, [1, 1, 1, 1], [1, 1, 1, 1], 0.0, 0.0);
    GaugeComponents.appendText(buf, typeface, "BPM", cx, cy - radius * 0.52, radius * 0.20, [0.58, 0.58, 0.62, 0.96], "center", 0.6, 0.03, 0.0, [0, 0, 0, 0], 0.96);

    const gLoad = Math.hypot(reading.longitudinalG ?? 0.0, reading.lateralG ?? 0.0);
    const bpm   = 72 + Math.round((reading.throttle01 ?? 0.0) * 14.0 + gLoad * 8.0);
    GaugeComponents.appendText(buf, typeface, `${bpm}`, cx, cy - radius * 0.08, radius * 0.42, [1, 1, 1, 1], "center", 1.3, 0.03, 0.0, [0, 0, 0, 0], 1.00);

    const beat = 1.0 + 0.06 * Math.max(0.0, Math.sin((reading.elapsedSeconds ?? 0.0) * 7.5));
    GaugeComponents.appendComplicationGlyph(
        buf, 18, cx, cy + radius * 0.46, radius * 0.54 * beat, radius * 0.54 * beat,
        [0.99, 0.26, 0.30, 1.0], [1, 1, 1, 1], 0.0, 1.0
    );
}

function appendVioletSectorPieComplication(buf, cx, cy, radius, reading)
{
    const sweep01 = Math.max(0.15, Math.min(0.92, 0.625 + 0.08 * Math.sin((reading.elapsedSeconds ?? 0.0) * 0.45)));
    GaugeComponents.appendComplicationGlyph(buf, 19, cx, cy, radius * 2.0, radius * 2.0, [1, 1, 1, 1], [1, 1, 1, 1], 0.0, sweep01);
}

function appendGradientTempArcComplication(buf, typeface, cx, cy, radius, config)
{
    const ambientC = (config?.driverCabinCelsius ?? config?.driverTempC ?? 20.5) - 10.5;
    const beadPos  = Math.max(0.05, Math.min(0.88, 0.09 + (ambientC - 10.0) / 38.0));
    GaugeComponents.appendComplicationGlyph(buf, 20, cx, cy, radius * 2.0, radius * 2.0, [1, 1, 1, 1], [1, 1, 1, 1], 0.0, beadPos);

    GaugeComponents.appendText(buf, typeface, `${Math.round(ambientC)}`, cx, cy - radius * 0.04, radius * 0.43, [1, 1, 1, 1], "center", 1.3, 0.03, 0.0, [0, 0, 0, 0], 1.00);
    GaugeComponents.appendText(buf, typeface, "C^", cx + radius * 0.04, cy + radius * 0.54, radius * 0.25, [0.64, 0.84, 0.94, 0.96], "center", 0.8, 0.02, 0.0, [0, 0, 0, 0], 0.96);
}

function appendIsometricCubeComplication(buf, cx, cy, radius)
{
    const segs = [
        { s: -87.0, w: 115.0, c0: [0.34, 0.46, 0.66, 0.98], c1: [0.40, 0.36, 0.72, 0.98] },
        { s:  34.0, w: 112.0, c0: [0.68, 0.42, 0.98, 1.00], c1: [0.50, 0.28, 0.90, 1.00] },
        { s: 152.0, w: 115.0, c0: [0.36, 0.26, 0.64, 0.98], c1: [0.22, 0.24, 0.32, 0.96] },
    ];
    for (const seg of segs)
    {
        GaugeComponents.appendCircularArc(buf, {
            centerX: cx, centerY: cy, innerRadiusPx: radius * 0.70, outerRadiusPx: radius * 0.92,
            startAngleRad: seg.s * kDegToRad, sweepAngleRad: seg.w * kDegToRad,
            roundCaps: false, startColor: seg.c0, endColor: seg.c1,
        });
    }
    GaugeComponents.appendComplicationGlyph(buf, 21, cx, cy + radius * 0.02, radius * 1.08, radius * 1.08, [1, 1, 1, 1]);
}

function appendNextHorizonScheduleComplication(buf, typeface, cx, cy, radius)
{
    GaugeComponents.appendText(buf, typeface, "NEXT", cx, cy - radius * 0.48, radius * 0.23, [0.84, 0.86, 0.90, 0.96], "center", 0.7, 0.03, 0.0, [0, 0, 0, 0], 0.96);
    GaugeComponents.appendComplicationGlyph(buf, 22, cx, cy + radius * 0.04, radius * 2.02, radius * 2.02, [1, 1, 1, 1], [1, 1, 1, 1], 0.0, 0.0);

    const espresso = [0.07, 0.05, 0.02, 0.98];
    GaugeComponents.appendText(buf, typeface, "15:30", cx, cy + radius * 0.21, radius * 0.29, espresso, "center", 1.1, 0.025, 0.0, [0, 0, 0, 0], 0.98);
    GaugeComponents.appendText(buf, typeface, "12", cx - radius * 0.13, cy + radius * 0.56, radius * 0.23, espresso, "center", 0.9, 0.02, 0.0, [0, 0, 0, 0], 0.98);
    GaugeComponents.appendComplicationGlyph(buf, 22, cx + radius * 0.15, cy + radius * 0.56, radius * 0.30, radius * 0.30, espresso, espresso, 0.0, 1.0);
}

function appendSevenNodeSkierComplication(buf, typeface, cx, cy, radius)
{
    GaugeComponents.appendCircularArc(buf, {
        centerX: cx, centerY: cy, innerRadiusPx: radius * 0.72, outerRadiusPx: radius * 0.76,
        startAngleRad: -198.0 * kDegToRad, sweepAngleRad: 216.0 * kDegToRad,
        startColor: [0.12, 0.32, 0.40, 0.90], endColor: [0.12, 0.32, 0.40, 0.90],
    });
    GaugeComponents.appendCircularArc(buf, {
        centerX: cx, centerY: cy, innerRadiusPx: radius * 0.72, outerRadiusPx: radius * 0.76,
        startAngleRad: -198.0 * kDegToRad, sweepAngleRad: 144.0 * kDegToRad,
        startColor: [0.36, 0.88, 0.99, 0.96], endColor: [0.36, 0.88, 0.99, 0.96],
    });

    for (let n = 0; n < 7; n++)
    {
        const ang = (-198.0 + n * 36.0) * kDegToRad;
        const nx  = cx + Math.cos(ang) * radius * 0.74;
        const ny  = cy + Math.sin(ang) * radius * 0.74;
        const col = (n < 5) ? [0.42, 0.92, 1.00, 1.0] : [0.14, 0.36, 0.44, 0.94];
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: nx, centerY: ny, widthPx: radius * 0.25, heightPx: radius * 0.25,
            cornerRadiusPx: radius * 0.125, borderThicknessPx: radius * 0.052,
            primaryColor: [0.03, 0.04, 0.05, 1.0], secondaryColor: col,
        });
    }

    GaugeComponents.appendText(buf, typeface, "5/7", cx, cy - radius * 0.18, radius * 0.30, [0.96, 0.99, 1.00, 0.98], "center", 1.0, 0.02, 0.0, [0, 0, 0, 0], 0.98);
    GaugeComponents.appendComplicationGlyph(buf, 23, cx, cy + radius * 0.34, radius * 1.08, radius * 1.08, [1, 1, 1, 1]);
}

function appendCrimsonWireframeBowlComplication(buf, typeface, cx, cy, radius, reading)
{
    const loadPct = Math.max(8, Math.min(99, 18 + Math.round((reading.throttle01 ?? 0.0) * 54.0)));
    GaugeComponents.appendText(buf, typeface, `${loadPct}%`, cx, cy - radius * 0.56, radius * 0.31, [0.98, 0.99, 1.00, 0.98], "center", 1.0, 0.02, 0.0, [0, 0, 0, 0], 0.98);
    GaugeComponents.appendComplicationGlyph(buf, 24, cx, cy + radius * 0.12, radius * 1.88, radius * 1.88, [1, 1, 1, 1]);
}

function appendAcousticDecibelComplication(buf, typeface, cx, cy, radius, reading)
{
    const rpm01    = Math.max(0.0, Math.min(1.1, (reading.engineRpm ?? 2520.0) / Math.max(reading.redlineRpm ?? 7200.0, 1000.0)));
    const dbVal    = Math.max(68, Math.min(108, 90 + Math.round((rpm01 - 0.35) * 18.0)));
    const litPills = Math.max(3, Math.min(13, Math.round((dbVal - 52.0) / 4.2)));

    GaugeComponents.appendText(buf, typeface, `${dbVal}dB`, cx, cy - radius * 0.52, radius * 0.31, [1, 1, 1, 1], "center", 1.0, 0.02, 0.0, [0, 0, 0, 0], 0.98);

    const arcOrigY = cy + radius * 0.72;
    for (let p = 0; p < 13; p++)
    {
        const ang = -0.5 * kPi + (p - 6) * 0.135;
        const col = (p < litPills) ? [0.99, 0.80, 0.16, 1.0] : [0.32, 0.34, 0.39, 0.88];
        appendLineCapsule(
            buf,
            cx + Math.cos(ang) * radius * 0.68, arcOrigY + Math.sin(ang) * radius * 0.68,
            cx + Math.cos(ang) * radius * 0.84, arcOrigY + Math.sin(ang) * radius * 0.84,
            radius * 0.052, col
        );
    }

    GaugeComponents.appendComplicationGlyph(buf, 25, cx, cy + radius * 0.38, radius * 0.82, radius * 0.82, [0.99, 0.79, 0.14, 1.0]);
}

function appendChronoSecondsSubdialComplication(buf, typeface, cx, cy, radius, reading)
{
    appendDarkComplicationBase(buf, cx, cy, radius, [0.03, 0.03, 0.04, 0.99], [0.12, 0.13, 0.16, 0.5]);

    GaugeComponents.appendCircularArc(buf, {
        centerX: cx, centerY: cy, innerRadiusPx: radius * 0.90, outerRadiusPx: radius * 0.95,
        startAngleRad: 0.0, sweepAngleRad: 2.0 * kPi, startColor: [0.95, 0.96, 0.99, 0.98], endColor: [0.95, 0.96, 0.99, 0.98],
    });
    GaugeComponents.appendCircularArc(buf, {
        centerX: cx, centerY: cy, innerRadiusPx: radius * 0.80, outerRadiusPx: radius * 0.84,
        startAngleRad: 0.0, sweepAngleRad: 2.0 * kPi, startColor: [0.86, 0.88, 0.92, 0.94], endColor: [0.86, 0.88, 0.92, 0.94],
    });

    for (let s = 0; s < 60; s++)
    {
        const ang   = s * 6.0 * kDegToRad - 0.5 * kPi;
        const major = (s % 5 === 0);
        const r0    = radius * (major ? 0.66 : 0.72);
        const r1    = radius * 0.79;
        appendLineCapsule(
            buf,
            cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0,
            cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1,
            major ? 1.7 : 1.0,
            major ? [0.95, 0.96, 0.99, 0.95] : [0.60, 0.62, 0.68, 0.82]
        );
    }

    GaugeComponents.appendText(buf, typeface, "60", cx, cy - radius * 0.45, radius * 0.23, [0.98, 0.99, 1.00, 0.98], "center", 0.8, 0.02, 0.0, [0, 0, 0, 0], 0.96);
    GaugeComponents.appendText(buf, typeface, "20", cx + radius * 0.37, cy + radius * 0.24, radius * 0.22, [0.96, 0.97, 1.00, 0.96], "center", 0.8, 0.02, 0.0, [0, 0, 0, 0], 0.96);
    GaugeComponents.appendText(buf, typeface, "40", cx - radius * 0.37, cy + radius * 0.24, radius * 0.22, [0.96, 0.97, 1.00, 0.96], "center", 0.8, 0.02, 0.0, [0, 0, 0, 0], 0.96);

    const secVal  = (40.6 + (reading.elapsedSeconds ?? 0.0)) % 60.0;
    const handA   = -0.5 * kPi + (secVal / 60.0) * 2.0 * kPi;
    const redHand = [0.96, 0.22, 0.24, 1.0];
    appendLineCapsule(buf, cx, cy, cx + Math.cos(handA) * radius * 0.77, cy + Math.sin(handA) * radius * 0.77, radius * 0.060, redHand, 1.8);
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx, centerY: cy, widthPx: radius * 0.17, heightPx: radius * 0.17,
        cornerRadiusPx: radius * 0.085, primaryColor: redHand, secondaryColor: redHand,
    });
}

function appendConcentricActivityRingsComplication(buf, cx, cy, radius, reading)
{
    const outer01 = Math.max(0.20, Math.min(0.96, 0.58 + 0.28 * (reading.throttle01 ?? 0.0)));
    const inner01 = Math.max(0.18, Math.min(0.94, 0.32 + 0.38 * ((reading.powerKw ?? 60.0) / 420.0)));

    GaugeComponents.appendCircularArc(buf, {
        centerX: cx, centerY: cy, innerRadiusPx: radius * 0.69, outerRadiusPx: radius * 0.92,
        startAngleRad: 0.0, sweepAngleRad: 2.0 * kPi, startColor: [0.26, 0.10, 0.11, 0.96], endColor: [0.26, 0.10, 0.11, 0.96],
    });
    GaugeComponents.appendCircularArc(buf, {
        centerX: cx, centerY: cy, innerRadiusPx: radius * 0.69, outerRadiusPx: radius * 0.92,
        startAngleRad: -0.5 * kPi, sweepAngleRad: outer01 * 2.0 * kPi, roundCaps: true,
        startColor: [0.96, 0.28, 0.32, 1.0], endColor: [0.99, 0.40, 0.42, 1.0],
    });

    GaugeComponents.appendCircularArc(buf, {
        centerX: cx, centerY: cy, innerRadiusPx: radius * 0.43, outerRadiusPx: radius * 0.65,
        startAngleRad: 0.0, sweepAngleRad: 2.0 * kPi, startColor: [0.24, 0.20, 0.05, 0.96], endColor: [0.24, 0.20, 0.05, 0.96],
    });
    GaugeComponents.appendCircularArc(buf, {
        centerX: cx, centerY: cy, innerRadiusPx: radius * 0.43, outerRadiusPx: radius * 0.65,
        startAngleRad: -0.5 * kPi, sweepAngleRad: inner01 * 2.0 * kPi, roundCaps: true,
        startColor: [0.98, 0.78, 0.10, 1.0], endColor: [1.00, 0.88, 0.24, 1.0],
    });
}

function appendEmeraldElevationComplication(buf, typeface, cx, cy, radius, reading)
{
    const emerald = [0.22, 0.86, 0.48, 1.0];
    const slate   = [0.34, 0.37, 0.43, 0.94];
    const segs    = [
        { s:   8.0, w: 78.0, lit: true  },
        { s:  92.0, w: 76.0, lit: false },
        { s: 192.0, w: 74.0, lit: false },
        { s: -88.0, w: 56.0, lit: false },
        { s: -26.0, w: 28.0, lit: false },
    ];
    for (const seg of segs)
    {
        const col = seg.lit ? emerald : slate;
        GaugeComponents.appendCircularArc(buf, {
            centerX: cx, centerY: cy, innerRadiusPx: radius * 0.73, outerRadiusPx: radius * 0.92,
            startAngleRad: seg.s * kDegToRad, sweepAngleRad: seg.w * kDegToRad,
            roundCaps: false, startColor: col, endColor: col,
        });
    }

    for (let t = -1; t <= 1; t++)
    {
        const ang = kPi + t * 0.09;
        const r0  = radius * (t === 0 ? 0.71 : 0.75);
        const r1  = radius * 0.92;
        appendLineCapsule(
            buf,
            cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0,
            cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1,
            t === 0 ? 2.0 : 1.4, [0.62, 0.65, 0.72, 0.92]
        );
    }

    GaugeComponents.appendComplicationGlyph(buf, 26, cx, cy - radius * 0.39, radius * 0.38, radius * 0.38, emerald);
    const gradePct = Math.max(12, Math.min(95, 36 + Math.round((reading.chassisPitchDeg ?? 0.0) * 3.0)));
    GaugeComponents.appendText(buf, typeface, `${gradePct}%`, cx, cy + radius * 0.02, radius * 0.31, [1, 1, 1, 1], "center", 1.0, 0.02, 0.0, [0, 0, 0, 0], 0.98);
    GaugeComponents.appendText(buf, typeface, "H", cx, cy + radius * 0.40, radius * 0.22, [0.92, 0.95, 0.98, 0.96], "center", 0.9, 0.02, 0.0, [0, 0, 0, 0], 0.96);
}

function appendLidarRadarComplication(buf, typeface, cx, cy, radius, reading)
{
    const sweepOsc   = Math.sin(reading.elapsedSeconds * 1.35) * 0.18;
    const leadLocked = reading.arHud?.leadVehicleDetected ? 1.0 : 0.0;

    // Sub-pixel bottom-origin LiDAR fan + 3 concentric range rings + emitter bullseye (Category 12 Variant 3)
    GaugeComponents.appendComplicationGlyph(
        buf, 3, cx, cy, radius * 2.0, radius * 2.0,
        [1, 1, 1, 1], [1, 1, 1, 1], 0.0, sweepOsc, leadLocked
    );

    if (reading.arHud?.leadVehicleDetected)
    {
        const distM = Math.round(reading.arHud.leadVehicleForwardMeters ?? 75);
        GaugeComponents.appendText(
            buf, typeface, `${distM}m`, cx, cy - radius * 0.62, radius * 0.18,
            [0.78, 1.0, 0.84, 0.92], "center", 0.4, 0.02, 0.0, [0, 0, 0, 0], 0.94
        );
    }
}

function appendThermalCapsuleComplication(buf, typeface, cx, cy, radius, reading)
{
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx,
        centerY: cy,
        widthPx: radius * 1.94,
        heightPx: radius * 1.94,
        cornerRadiusPx: radius * 0.97,
        borderThicknessPx: 1.2,
        primaryColor: [0.055, 0.060, 0.072, 0.98],
        secondaryColor: [0.16, 0.18, 0.21, 0.70],
    });

    const coolantC    = reading.coolantCelsius ?? 91.0;
    const tempNorm    = clamp01((coolantC - 50.0) / 70.0);
    const tickCount   = 23;
    const activeTicks = Math.max(4, Math.min(tickCount, Math.round(tempNorm * tickCount)));

    for (let i = 0; i < tickCount; i++)
    {
        const frac = i / (tickCount - 1);
        const ang  = (-200.0 + frac * 220.0) * kDegToRad;
        const r0   = radius * 0.72;
        const r1   = radius * 0.86;

        let col;
        if (frac < 0.35)
        {
            col = lerpRgba([0.24, 0.44, 0.98, 1.0], [0.56, 0.76, 1.00, 1.0], frac / 0.35);
        }
        else if (frac < 0.68)
        {
            col = lerpRgba([0.56, 0.76, 1.00, 1.0], [0.96, 0.82, 0.72, 1.0], (frac - 0.35) / 0.33);
        }
        else
        {
            col = lerpRgba([0.96, 0.82, 0.72, 1.0], [0.88, 0.50, 0.32, 1.0], (frac - 0.68) / 0.32);
        }

        if (i >= activeTicks)
        {
            col = [col[0] * 0.34, col[1] * 0.34, col[2] * 0.36, 0.75];
        }

        appendLineCapsule(
            buf,
            cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0,
            cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1,
            radius * 0.055, col
        );
    }

    GaugeComponents.appendText(
        buf, typeface, `${Math.round(coolantC)}°`, cx + radius * 0.04, cy - radius * 0.02, radius * 0.40,
        [0.98, 0.99, 1.0, 1.0], "center", 0.5, 0.035, 0.0, [0, 0, 0, 0], 0.95
    );

    // 3 delicate sinusoidal copper-peach heat filaments underneath (Category 12 Variant 9)
    GaugeComponents.appendComplicationGlyph(
        buf, 9, cx, cy + radius * 0.52, radius * 0.38, radius * 0.32,
        [0.88, 0.56, 0.38, 0.96]
    );
}

function appendSosOctagonComplication(buf, typeface, cx, cy, radius)
{
    GaugeComponents.appendComplicationGlyph(
        buf, 0, cx, cy, radius * 1.94, radius * 1.94,
        [0.92, 0.27, 0.22, 1.0], [0.54, 0.13, 0.11, 1.0]
    );

    GaugeComponents.appendText(
        buf, typeface, "SOS", cx, cy + 1.0, radius * 0.32,
        [1, 1, 1, 1], "center", 2.0, 0.035, 0.0, [0, 0, 0, 0], 0.95
    );
}

function appendCobaltChatComplication(buf, cx, cy, radius, voiceWaveMode)
{
    GaugeComponents.appendComplicationGlyph(
        buf, 4, cx, cy, radius * 1.96, radius * 1.96,
        [1, 1, 1, 1], [1, 1, 1, 1], 0.0, voiceWaveMode ? 1.0 : 0.0
    );
}

function appendCompassChronoComplication(buf, typeface, cx, cy, radius, reading)
{
    GaugeComponents.appendRoundedPanel(buf, {
        centerX: cx,
        centerY: cy,
        widthPx: radius * 1.94,
        heightPx: radius * 1.94,
        cornerRadiusPx: radius * 0.97,
        borderThicknessPx: 1.2,
        primaryColor: [0.055, 0.060, 0.072, 0.98],
        secondaryColor: [0.18, 0.20, 0.24, 0.72],
    });

    const rawHdg     = 149.0 + (reading.elapsedSeconds ?? 0.0) * 1.2 - (reading.steeringNormalized ?? 0.0) * 22.0;
    const headingDeg = ((rawHdg % 360.0) + 360.0) % 360.0;
    const baseRot    = -headingDeg * kDegToRad;

    for (let i = 0; i < 36; i++)
    {
        if (i % 9 === 0) continue;
        const ang = baseRot + i * 10.0 * kDegToRad - 0.5 * kPi;
        if (Math.abs(Math.sin(ang + 0.5 * kPi)) < 0.14 && Math.cos(ang + 0.5 * kPi) > 0.95) continue;

        const major = (i % 3 === 0);
        const r0    = radius * (major ? 0.73 : 0.78);
        const r1    = radius * 0.87;
        appendLineCapsule(
            buf,
            cx + Math.cos(ang) * r0, cy + Math.sin(ang) * r0,
            cx + Math.cos(ang) * r1, cy + Math.sin(ang) * r1,
            major ? 2.0 : 1.3,
            major ? [0.76, 0.79, 0.84, 0.92] : [0.42, 0.45, 0.50, 0.75]
        );
    }

    const cardLabels = ["N", "E", "S", "W"];
    for (let c = 0; c < 4; c++)
    {
        const ang = baseRot + c * 0.5 * kPi - 0.5 * kPi;
        if (Math.sin(ang) < -0.92 && Math.abs(Math.cos(ang)) < 0.22) continue;
        const lr  = radius * 0.78;
        const col = c === 0 ? [0.95, 0.28, 0.24, 1.0] : [0.78, 0.81, 0.86, 0.92];
        GaugeComponents.appendText(
            buf, typeface, cardLabels[c], cx + Math.cos(ang) * lr, cy + Math.sin(ang) * lr,
            radius * 0.16, col, "center", 0.0, 0.03, 0.0, [0, 0, 0, 0], 0.95
        );
    }

    // Bold orange 12-o'clock lubber pointer capsule
    appendLineCapsule(
        buf, cx, cy - radius * 0.90, cx, cy - radius * 0.72, radius * 0.09,
        [0.98, 0.48, 0.14, 1.0], 3.0
    );

    // Subtle amber GT/Vector silhouette watermark (Category 12 Variant 12)
    GaugeComponents.appendComplicationGlyph(
        buf, 12, cx, cy + radius * 0.02, radius * 0.72, radius * 0.72,
        [0.98, 0.62, 0.14, 0.20], [1, 1, 1, 1], 0.0, 0.0
    );

    GaugeComponents.appendText(
        buf, typeface, `${Math.round(headingDeg)}°`, cx + radius * 0.03, cy - radius * 0.06, radius * 0.31,
        [1, 1, 1, 1], "center", 1.3, 0.035, 0.0, [0, 0, 0, 0], 1.00
    );

    const octants = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];
    const octIdx  = Math.round(headingDeg / 45.0) & 7;
    GaugeComponents.appendText(
        buf, typeface, octants[octIdx], cx, cy + radius * 0.28, radius * 0.18,
        [0.66, 0.70, 0.76, 0.94], "center", 0.8, 0.02, 0.0, [0, 0, 0, 0], 0.95
    );
}

function appendHazardSensorComplication(buf, cx, cy, radius)
{
    GaugeComponents.appendComplicationGlyph(
        buf, 5, cx, cy, radius * 1.96, radius * 1.96, [1, 1, 1, 1]
    );
}

function appendV2xSignalComplication(buf, typeface, cx, cy, radius, showDialRim = true)
{
    if (showDialRim)
    {
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: cx,
            centerY: cy,
            widthPx: radius * 1.94,
            heightPx: radius * 1.94,
            cornerRadiusPx: radius * 0.97,
            borderThicknessPx: 1.2,
            primaryColor: [0.055, 0.060, 0.072, 0.98],
            secondaryColor: [0.16, 0.19, 0.22, 0.72],
        });
    }

    GaugeComponents.appendText(
        buf, typeface, "5G", cx, cy - radius * 0.54, radius * 0.33,
        [0.98, 0.99, 1.0, 1.0], "center", 0.9, 0.035, 0.0, [0, 0, 0, 0], 0.98
    );

    GaugeComponents.appendComplicationGlyph(
        buf, 17, cx, cy + radius * 0.02, radius * 1.78, radius * 1.06,
        [0.34, 0.88, 0.84, 1.0]
    );

    GaugeComponents.appendText(
        buf, typeface, "eSIM", cx, cy + radius * 0.58, radius * 0.22,
        [0.78, 0.82, 0.87, 0.96], "center", 0.6, 0.02, 0.0, [0, 0, 0, 0], 0.96
    );
}

//------------------------------------------------------------------------------------------------------------------------
//                                        MAIN DASHBOARD WIDGET DISPLAY ENCODER
//------------------------------------------------------------------------------------------------------------------------

export class DashboardWidgetOverlayEncoder
{
    static MaxConcurrentPopups = 2;

    constructor()
    {
        this.activePopups        = [];
        this.prevLowFuelLatched  = false;
        this.prevHazardLatched   = false;
        this.prevTireWarnLatched = false;
        this.lastWidthPx         = 1280;
        this.lastHeightPx        = 720;
    }

    defaultCopyForKind(kind)
    {
        switch (kind)
        {
            case DashboardPopupKind.FuelLowWarning:
                return ["Fuel Reserve Low", "6.2L Left  -  32 km Range  -  Route Oasis"];
            case DashboardPopupKind.CrewChatMessage:
                return ["Convoy Crew Chat", "Lead Car: Sector 2 clear, apex line open"];
            case DashboardPopupKind.HazardProximityAlert:
                return ["Forward Hazard Alert", "Sensor warning: obstacle ahead in lane"];
            case DashboardPopupKind.TirePressureWarning:
                return ["Tire Thermal Alert", "Rear-Right 104C  -  2.42 bar peak"];
            case DashboardPopupKind.EmergencySosReady:
                return ["SOS Telematics Armed", "5G eSIM emergency crash beacon active"];
            case DashboardPopupKind.RangeForecastAdvisory:
            default:
                return ["Energy Forecast", "Regen +14%  -  318 km projected range"];
        }
    }

    spawnPopup(kind, headline = "", subline = "", lifetimeSec = 3.4)
    {
        const clampedLife = Math.max(1.0, Math.min(5.0, lifetimeSec));
        const [defHead, defSub] = this.defaultCopyForKind(kind);
        const resolvedHead = headline || defHead;
        const resolvedSub  = subline  || defSub;

        for (const existing of this.activePopups)
        {
            if (existing.kind === kind)
            {
                existing.headline     = resolvedHead;
                existing.subline      = resolvedSub;
                existing.totalSec     = clampedLife;
                existing.remainingSec = clampedLife;
                existing.ageSec       = 0.0;
                return;
            }
        }

        if (this.activePopups.length >= DashboardWidgetOverlayEncoder.MaxConcurrentPopups)
        {
            this.activePopups.shift();
        }

        this.activePopups.push({
            kind,
            headline: resolvedHead,
            subline: resolvedSub,
            totalSec: clampedLife,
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
        const dt       = Math.max(0.0, Math.min(0.25, reading.deltaSeconds ?? 0.016));
        const lifetime = Math.max(1.0, Math.min(5.0, config.popupLifetimeSec ?? 3.5));

        if (dt > 0.0)
        {
            for (const p of this.activePopups)
            {
                p.ageSec       += dt;
                p.remainingSec -= dt;
            }
            this.activePopups = this.activePopups.filter(p => p.remainingSec > 0.0);
        }

        const lowFuelNow = (reading.fuelLevel01 ?? 0.68) <= 0.16;
        if (lowFuelNow && !this.prevLowFuelLatched)
        {
            this.spawnPopup(DashboardPopupKind.FuelLowWarning, "", "", lifetime);
        }
        this.prevLowFuelLatched = lowFuelNow;

        const hazardNow = Boolean(reading.arHud?.oncomingThreatActive || reading.arHud?.animalCrossingActive);
        if (hazardNow && !this.prevHazardLatched)
        {
            this.spawnPopup(
                DashboardPopupKind.HazardProximityAlert,
                reading.arHud?.oncomingThreatActive ? "Oncoming Lane Threat" : "Bio-LiDAR Animal Alert",
                reading.arHud?.oncomingThreatActive ? "Evade right immediately - closing fast" : "Crossing stag 48 m ahead - auto brake",
                lifetime
            );
        }
        this.prevHazardLatched = hazardNow;

        const maxTyreC = Math.max(
            reading.corners?.[0]?.tyreSurfaceCelsius ?? 84,
            reading.corners?.[1]?.tyreSurfaceCelsius ?? 86,
            reading.corners?.[2]?.tyreSurfaceCelsius ?? 91,
            reading.corners?.[3]?.tyreSurfaceCelsius ?? 93
        );
        const tireHotNow = maxTyreC >= 106.0;
        if (tireHotNow && !this.prevTireWarnLatched)
        {
            this.spawnPopup(DashboardPopupKind.TirePressureWarning, "", "", lifetime);
        }
        this.prevTireWarnLatched = tireHotNow;
    }

    appendBottomNavigationDock(buf, typeface, activeLayout)
    {
        const w     = buf.widthPx;
        const h     = buf.heightPx;
        const dockH = 76.0;
        const dockY = h - 0.5 * dockH;

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 0.5 * w,
            centerY: dockY,
            widthPx: w,
            heightPx: dockH,
            cornerRadiusPx: 0.0,
            gradientMode: 1.0,
            primaryColor: [0.025, 0.024, 0.036, 0.96],
            secondaryColor: [0.050, 0.046, 0.072, 0.99],
        });
        appendLineCapsule(buf, 0.0, h - dockH, w, h - dockH, 1.2, [0.22, 0.21, 0.30, 0.55]);

        const colX     = [w * 0.14, w * 0.31, w * 0.50, w * 0.69, w * 0.86];
        const motifY   = dockY - 9.0;
        const labelY   = dockY + 21.0;
        const litWhite = [0.98, 0.98, 1.00, 1.00];
        const dimGrey  = [0.56, 0.58, 0.65, 0.88];

        const ringsAct = activeLayout === WidgetLayoutMode.CircularComplications;
        GaugeComponents.appendComplicationGlyph(buf, 13, colX[0], motifY, 28.0, 28.0, ringsAct ? litWhite : dimGrey);
        GaugeComponents.appendText(buf, typeface, "Rings", colX[0], labelY, 12.5, ringsAct ? litWhite : dimGrey, "center", 0.4, 0.015, 0.0, [0, 0, 0, 0], 0.96);

        const chronoAct = activeLayout === WidgetLayoutMode.HorologicalComplications;
        GaugeComponents.appendComplicationGlyph(buf, 10, colX[1], motifY, 29.0, 29.0, chronoAct ? litWhite : dimGrey);
        GaugeComponents.appendText(buf, typeface, "Chrono", colX[1], labelY, 12.5, chronoAct ? litWhite : dimGrey, "center", 0.4, 0.015, 0.0, [0, 0, 0, 0], 0.96);

        GaugeComponents.appendComplicationGlyph(buf, 15, colX[2], dockY - 1.0, 104.0, 62.0, [1, 1, 1, 1]);

        const bentoAct = activeLayout === WidgetLayoutMode.BentoTelemetryCards;
        GaugeComponents.appendComplicationGlyph(buf, 14, colX[3], motifY, 29.0, 29.0, bentoAct ? litWhite : [0.74, 0.75, 0.82, 0.92]);
        GaugeComponents.appendText(buf, typeface, "Stats", colX[3], labelY, 12.5, bentoAct ? litWhite : dimGrey, "center", 0.4, 0.015, 0.0, [0, 0, 0, 0], 0.96);

        const hybAct = activeLayout === WidgetLayoutMode.HybridDriverDock;
        GaugeComponents.appendComplicationGlyph(buf, 16, colX[4], motifY, 29.0, 29.0, hybAct ? litWhite : dimGrey);
        GaugeComponents.appendText(buf, typeface, "Hybrid", colX[4], labelY, 12.5, hybAct ? litWhite : dimGrey, "center", 0.4, 0.015, 0.0, [0, 0, 0, 0], 0.96);
    }

    appendHorologicalMatrix(buf, typeface, reading, config, popupPush01)
    {
        const w     = buf.widthPx;
        const colX  = [w * 0.175, w * 0.392, w * 0.608, w * 0.825];
        const topY  = 84.0  + 60.0 * popupPush01;
        const stepY = 148.0 - 22.0 * popupPush01;
        const rad   = 65.0  - 10.0 * popupPush01;

        const row1Y = topY;
        const row2Y = topY + stepY;
        const row3Y = topY + stepY * 2.0;
        const row4Y = topY + stepY * 3.0;

        appendLiquidFuelComplication(buf, typeface, colX[0], row1Y, rad, reading, true);
        appendWorldTimerRomanComplication(buf, typeface, colX[1], row1Y, rad, reading);
        appendDualCrescentSplitComplication(buf, typeface, colX[2], row1Y, rad, reading);
        appendSegmentedDurationComplication(buf, typeface, colX[3], row1Y, rad, reading);

        appendBiometricHeartComplication(buf, typeface, colX[0], row2Y, rad, reading);
        appendV2xSignalComplication(buf, typeface, colX[1], row2Y, rad, false);
        appendVioletSectorPieComplication(buf, colX[2], row2Y, rad, reading);
        appendGradientTempArcComplication(buf, typeface, colX[3], row2Y, rad, config);

        appendIsometricCubeComplication(buf, colX[0], row3Y, rad);
        appendNextHorizonScheduleComplication(buf, typeface, colX[1], row3Y, rad);
        appendSevenNodeSkierComplication(buf, typeface, colX[2], row3Y, rad);
        appendCrimsonWireframeBowlComplication(buf, typeface, colX[3], row3Y, rad, reading);

        appendAcousticDecibelComplication(buf, typeface, colX[0], row4Y, rad, reading);
        appendChronoSecondsSubdialComplication(buf, typeface, colX[1], row4Y, rad, reading);
        appendConcentricActivityRingsComplication(buf, colX[2], row4Y, rad, reading);
        appendEmeraldElevationComplication(buf, typeface, colX[3], row4Y, rad, reading);
    }

    appendComplicationMatrix(buf, typeface, reading, compactLeftHalf, popupPush01)
    {
        const w = buf.widthPx;
        if (!compactLeftHalf)
        {
            const colX  = [w * 0.165, w * 0.388, w * 0.612, w * 0.835];
            const row1Y = 204.0 + 26.0 * popupPush01;
            const row2Y = 456.0 + 16.0 * popupPush01;
            const rad   = 94.0  - 8.0  * popupPush01;

            appendLiquidFuelComplication(buf, typeface, colX[0], row1Y, rad, reading);
            appendLidarRadarComplication(buf, typeface, colX[1], row1Y, rad, reading);
            appendThermalCapsuleComplication(buf, typeface, colX[2], row1Y, rad, reading);
            appendSosOctagonComplication(buf, typeface, colX[3], row1Y, rad);

            appendCobaltChatComplication(buf, colX[0], row2Y, rad, false);
            appendCompassChronoComplication(buf, typeface, colX[1], row2Y, rad, reading);
            appendHazardSensorComplication(buf, colX[2], row2Y, rad);
            appendV2xSignalComplication(buf, typeface, colX[3], row2Y, rad);
        }
        else
        {
            const colX  = [154.0, 382.0];
            const row1Y = 206.0 + 26.0 * popupPush01;
            const row2Y = 452.0 + 16.0 * popupPush01;
            const rad   = 88.0  - 8.0  * popupPush01;

            appendLiquidFuelComplication(buf, typeface, colX[0], row1Y, rad, reading);
            appendLidarRadarComplication(buf, typeface, colX[1], row1Y, rad, reading);
            appendThermalCapsuleComplication(buf, typeface, colX[0], row2Y, rad, reading);
            appendCobaltChatComplication(buf, colX[1], row2Y, rad, false);
        }
    }

    appendBentoTelemetrySuite(buf, typeface, reading, config, compactRightHalf, popupPush01)
    {
        const w     = buf.widthPx;
        const areaL = compactRightHalf ? (w * 0.50 + 8.0) : 44.0;
        const areaR = w - 44.0;
        const gap   = 18.0 - 4.0 * popupPush01;
        const fullW = areaR - areaL;
        const halfW = 0.5 * (fullW - gap);
        const leftX = areaL + 0.5 * halfW;
        const rghtX = areaR - 0.5 * halfW;

        const cardH  = 176.0 - 24.0 * popupPush01;
        const wideH  = 182.0 - 26.0 * popupPush01;
        const row1Cy = 122.0 + 56.0 * popupPush01;
        const row2Cy = row1Cy + cardH + gap;
        const row3Cy = row2Cy + 0.5 * cardH + gap + 0.5 * wideH;
        const sclY   = cardH / 176.0;

        const cardBg      = [0.082, 0.078, 0.106, 0.98];
        const cardRim     = [0.19,  0.19,  0.25,  0.76];
        const titleWhite  = [0.96,  0.96,  0.99,  0.96];
        const pureWhite   = [1.00,  1.00,  1.00,  1.00];
        const mutedLabel  = [0.52,  0.52,  0.60,  0.92];
        const coralAccent = [0.96,  0.46,  0.38,  1.00];

        const appendGlassCard = (cx, cy, cw, ch) => {
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: cx,
                centerY: cy,
                widthPx: cw,
                heightPx: ch,
                cornerRadiusPx: 26.0,
                borderThicknessPx: 1.2,
                gradientMode: 1.0,
                primaryColor: cardBg,
                secondaryColor: cardRim,
            });
        };

        // 1. Top-Left Card: "Fuel Forecast"
        {
            appendGlassCard(leftX, row1Cy, halfW, cardH);
            const lx = leftX - 0.5 * halfW + 26.0;
            const rx = leftX + 0.5 * halfW - 26.0;

            GaugeComponents.appendText(buf, typeface, "Fuel Forecast", lx, row1Cy - 56.0 * sclY, 16.0, titleWhite, "left", 0.4, 0.025, 0.0, [0, 0, 0, 0], 0.96);
            GaugeComponents.appendText(buf, typeface, ">", rx, row1Cy - 56.0 * sclY, 16.0, mutedLabel, "right", 0.0, 0.01);

            GaugeComponents.appendRoundedPanel(buf, {
                centerX: lx + 9.0, centerY: row1Cy - 12.0 * sclY,
                widthPx: 20.0, heightPx: 20.0, cornerRadiusPx: 10.0,
                primaryColor: [0.96, 0.46, 0.38, 0.24], secondaryColor: [0.96, 0.46, 0.38, 0.24],
            });
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: lx + 9.0, centerY: row1Cy - 12.0 * sclY,
                widthPx: 9.0, heightPx: 9.0, cornerRadiusPx: 4.5,
                primaryColor: coralAccent, secondaryColor: coralAccent,
            });

            const fuelPct = Math.max(0, Math.min(100, Math.round((reading.fuelLevel01 ?? 0.68) * 100.0)));
            const numStr  = String(fuelPct);
            const numX    = lx + 28.0;
            const numW    = GaugeComponents.measureTextWidth(typeface, numStr, 35.0 * sclY, 0.6, 0.95);
            GaugeComponents.appendText(buf, typeface, numStr, numX, row1Cy - 12.0 * sclY, 35.0 * sclY, pureWhite, "left", 0.6, 0.035, 0.0, [0, 0, 0, 0], 0.95);
            GaugeComponents.appendText(buf, typeface, "%", numX + numW + 4.0, row1Cy - 6.0 * sclY, 19.0 * sclY, titleWhite, "left", 0.0, 0.02, 0.0, [0, 0, 0, 0], 0.95);

            const graphY = row1Cy + 42.0 * sclY;
            const spanW  = rx - lx;
            for (let g = 0; g < 5; g++)
            {
                const gx = lx + spanW * (g / 4.0);
                appendLineCapsule(buf, gx, row1Cy + 18.0 * sclY, gx, row1Cy + 64.0 * sclY, 1.1, [1, 1, 1, 0.07]);
            }

            const midX = lx + spanW * 0.48;
            const midY = graphY - 4.0 * sclY;
            for (let d = 0; d < 4; d++)
            {
                const t0 = d * 0.24;
                const t1 = t0 + 0.14;
                appendLineCapsule(
                    buf,
                    lx + (midX - 14.0 - lx) * t0, graphY + (2.0 - 5.0 * t0) * sclY,
                    lx + (midX - 14.0 - lx) * t1, graphY + (2.0 - 5.0 * t1) * sclY,
                    3.4, [0.72, 0.36, 0.34, 0.88]
                );
            }

            GaugeComponents.appendQuadraticBezier(
                buf,
                midX + 8.0, midY + 1.0 * sclY,
                lx + spanW * 0.76, midY + 4.0 * sclY,
                rx, graphY + 20.0 * sclY,
                2.4, coralAccent, [0.92, 0.36, 0.48, 0.96]
            );

            GaugeComponents.appendRoundedPanel(buf, {
                centerX: midX, centerY: midY,
                widthPx: 15.0, heightPx: 15.0, cornerRadiusPx: 7.5,
                borderThicknessPx: 3.4, haloRadiusPx: 8.0,
                primaryColor: cardBg, secondaryColor: coralAccent,
            });
        }

        // 2. Top-Right Card: "Reaction Time"
        {
            appendGlassCard(rghtX, row1Cy, halfW, cardH);
            const lx = rghtX - 0.5 * halfW + 26.0;
            const rx = rghtX + 0.5 * halfW - 26.0;

            GaugeComponents.appendText(buf, typeface, "Reaction Time", lx, row1Cy - 56.0 * sclY, 16.0, titleWhite, "left", 0.4, 0.025, 0.0, [0, 0, 0, 0], 0.96);
            GaugeComponents.appendComplicationGlyph(buf, 10, lx + 11.0, row1Cy - 12.0 * sclY, 22.0, 22.0, [0.68, 0.62, 0.98, 1.0]);

            const respMs = Math.max(118, Math.min(290, Math.round(245.0 - (reading.throttle01 ?? 0.5) * 58.0 - (reading.brake01 ?? 0.0) * 42.0)));
            const msVal  = String(respMs);
            const numX   = lx + 30.0;
            const numW   = GaugeComponents.measureTextWidth(typeface, msVal, 35.0 * sclY, 0.6, 0.95);
            GaugeComponents.appendText(buf, typeface, msVal, numX, row1Cy - 12.0 * sclY, 35.0 * sclY, pureWhite, "left", 0.6, 0.035, 0.0, [0, 0, 0, 0], 0.95);
            GaugeComponents.appendText(buf, typeface, "ms", numX + numW + 6.0, row1Cy - 6.0 * sclY, 19.0 * sclY, titleWhite, "left", 0.3, 0.02, 0.0, [0, 0, 0, 0], 0.95);

            const fill01 = Math.max(0.12, Math.min(0.90, (respMs - 100.0) / 190.0));
            GaugeComponents.appendComplicationGlyph(buf, 8, 0.5 * (lx + rx), row1Cy + 34.0 * sclY, rx - lx, 14.0, [1, 1, 1, 1], [1, 1, 1, 1], 0.0, fill01, 0.0);

            GaugeComponents.appendText(buf, typeface, "100", lx, row1Cy + 58.0 * sclY, 12.5, mutedLabel, "left", 0.3);
            GaugeComponents.appendText(buf, typeface, "200", lx + (rx - lx) * 0.54, row1Cy + 58.0 * sclY, 12.5, mutedLabel, "center", 0.3);
        }

        // 3. Middle-Left Card: "Traction Risk"
        {
            appendGlassCard(leftX, row2Cy, halfW, cardH);
            const lx = leftX - 0.5 * halfW + 26.0;
            const rx = leftX + 0.5 * halfW - 26.0;

            GaugeComponents.appendText(buf, typeface, "Traction Risk", lx, row2Cy - 56.0 * sclY, 16.0, titleWhite, "left", 0.4, 0.025, 0.0, [0, 0, 0, 0], 0.96);
            GaugeComponents.appendText(buf, typeface, ">", rx, row2Cy - 56.0 * sclY, 16.0, mutedLabel, "right", 0.0, 0.01);

            const latAbs  = Math.abs(reading.lateralG ?? 0.0);
            const tier    = latAbs > 0.72 ? 2 : (latAbs > 0.32 ? 1 : 0);
            const tierLbl = tier === 2 ? "High" : (tier === 1 ? "Moderate" : "Low");
            GaugeComponents.appendText(buf, typeface, tierLbl, lx, row2Cy - 10.0 * sclY, 32.0 * sclY, pureWhite, "left", 0.4, 0.03, 0.0, [0, 0, 0, 0], 0.96);

            const segGap  = 7.0;
            const segW    = ((rx - lx) - 2.0 * segGap) / 3.0;
            const leftHs  = [7.5 * sclY, 10.0 * sclY, 12.5 * sclY];
            const rightHs = [9.8 * sclY, 12.2 * sclY, 14.5 * sclY];

            for (let s = 0; s < 3; s++)
            {
                const lit = s <= tier;
                const c0  = lit ? (tier === 2 ? [0.98, 0.42, 0.32, 1.0] : [0.98, 0.78, 0.48, 1.0]) : [0.17, 0.17, 0.21, 1.0];
                const c1  = lit ? (tier === 2 ? [0.94, 0.24, 0.22, 1.0] : [0.96, 0.62, 0.32, 1.0]) : [0.17, 0.17, 0.21, 1.0];
                GaugeComponents.appendComplicationGlyph(
                    buf, 7, lx + (segW + segGap) * s + 0.5 * segW, row2Cy + 42.0 * sclY,
                    segW, 28.0 * sclY, c0, c1, 0.0, leftHs[s], rightHs[s]
                );
            }
        }

        // 4. Middle-Right Card: "Regen Recovery"
        {
            appendGlassCard(rghtX, row2Cy, halfW, cardH);
            const lx = rghtX - 0.5 * halfW + 26.0;
            const rx = rghtX + 0.5 * halfW - 26.0;

            GaugeComponents.appendText(buf, typeface, "Regen Recovery", lx, row2Cy - 56.0 * sclY, 16.0, titleWhite, "left", 0.4, 0.025, 0.0, [0, 0, 0, 0], 0.96);
            GaugeComponents.appendComplicationGlyph(buf, 11, lx + 11.0, row2Cy - 12.0 * sclY, 23.0, 23.0, [0.26, 0.88, 0.78, 1.0]);

            const recPct = Math.max(12, Math.min(99, Math.round(61.0 + (reading.brake01 ?? 0.0) * 28.0 + (reading.throttle01 ?? 0.5) * 8.0)));
            const recTxt = String(recPct);
            const numX   = lx + 31.0;
            const numW   = GaugeComponents.measureTextWidth(typeface, recTxt, 35.0 * sclY, 0.6, 0.95);
            GaugeComponents.appendText(buf, typeface, recTxt, numX, row2Cy - 12.0 * sclY, 35.0 * sclY, pureWhite, "left", 0.6, 0.035, 0.0, [0, 0, 0, 0], 0.95);
            GaugeComponents.appendText(buf, typeface, "%", numX + numW + 4.0, row2Cy - 6.0 * sclY, 19.0 * sclY, titleWhite, "left", 0.0, 0.02, 0.0, [0, 0, 0, 0], 0.95);

            GaugeComponents.appendComplicationGlyph(buf, 8, 0.5 * (lx + rx), row2Cy + 34.0 * sclY, rx - lx, 14.0, [1, 1, 1, 1], [1, 1, 1, 1], 0.0, recPct * 0.01, 1.0);

            GaugeComponents.appendText(buf, typeface, "0", lx, row2Cy + 58.0 * sclY, 12.5, mutedLabel, "left", 0.3);
            GaugeComponents.appendText(buf, typeface, "50", 0.5 * (lx + rx), row2Cy + 58.0 * sclY, 12.5, mutedLabel, "center", 0.3);
        }

        // 5. Bottom Wide Card: "Powertrain Feel" + Two-Tone Faceted Golden Lightning Bolt
        {
            const wideCx = 0.5 * (areaL + areaR);
            appendGlassCard(wideCx, row3Cy, fullW, wideH);
            const lx = areaL + 28.0;

            GaugeComponents.appendText(buf, typeface, "Powertrain Feel", lx, row3Cy - 54.0 * sclY, 16.0, titleWhite, "left", 0.4, 0.025, 0.0, [0, 0, 0, 0], 0.96);

            let feelHeadline = "Twin-Turbo Armed";
            if (config.driveProfile === 0)      feelHeadline = "Balanced Grand Tour";
            else if (config.driveProfile === 2) feelHeadline = "Corsa Track Vectoring";
            else if (config.driveProfile === 3) feelHeadline = "Rear Slip Unlocked";

            GaugeComponents.appendText(buf, typeface, feelHeadline, lx, row3Cy + 2.0 * sclY, 27.0 * sclY, pureWhite, "left", 0.4, 0.03, 0.0, [0, 0, 0, 0], 0.96);

            const entryTxt = `${Math.round(reading.speedKph ?? 148)} km/h  -  4 Dashboard Displays Synced`;
            GaugeComponents.appendText(buf, typeface, entryTxt, lx, row3Cy + 42.0 * sclY, 14.0 * sclY, mutedLabel, "left", 0.3, 0.015, 0.0, [0, 0, 0, 0], 0.96);

            GaugeComponents.appendComplicationGlyph(buf, 6, areaR - 92.0, row3Cy + 6.0 * sclY, 142.0 * sclY, 142.0 * sclY, [1, 1, 1, 1]);
        }
    }

    appendTransientPopups(buf, typeface, reading)
    {
        if (this.activePopups.length === 0) return;

        const w         = buf.widthPx;
        const twoActive = this.activePopups.length >= 2;
        const cardW     = twoActive ? 568.0 : 580.0;
        const cardH     = 74.0;

        for (let idx = 0; idx < this.activePopups.length; idx++)
        {
            const p      = this.activePopups[idx];
            const enterT = smoothStep01(p.ageSec / 0.22);
            const exitT  = smoothStep01(p.remainingSec / 0.32);
            const vis    = enterT * exitT;
            if (vis <= 0.01) continue;

            const centerX = twoActive
                ? (idx === 0 ? (0.5 * w - 0.5 * cardW - 12.0) : (0.5 * w + 0.5 * cardW + 12.0))
                : (0.5 * w);
            const slideY = -(1.0 - enterT) * 28.0 - (1.0 - exitT) * 18.0;
            const cardY  = 46.0 + slideY;

            let accent = [0.98, 0.62, 0.16, vis];
            switch (p.kind)
            {
                case DashboardPopupKind.FuelLowWarning:        accent = [0.98, 0.64, 0.18, vis]; break;
                case DashboardPopupKind.CrewChatMessage:       accent = [0.16, 0.64, 1.00, vis]; break;
                case DashboardPopupKind.HazardProximityAlert:  accent = [0.98, 0.26, 0.26, vis]; break;
                case DashboardPopupKind.TirePressureWarning:   accent = [0.98, 0.74, 0.22, vis]; break;
                case DashboardPopupKind.EmergencySosReady:     accent = [0.94, 0.27, 0.22, vis]; break;
                case DashboardPopupKind.RangeForecastAdvisory: accent = [0.26, 0.88, 0.78, vis]; break;
                default: break;
            }

            GaugeComponents.appendRoundedPanel(buf, {
                centerX,
                centerY: cardY,
                widthPx: cardW,
                heightPx: cardH,
                cornerRadiusPx: 37.0,
                borderThicknessPx: 1.6,
                haloRadiusPx: 10.0,
                primaryColor: [0.055, 0.060, 0.082, 0.97 * vis],
                secondaryColor: [accent[0], accent[1], accent[2], 0.82 * vis],
            });

            const plaqueX = centerX - 0.5 * cardW + 38.0;
            switch (p.kind)
            {
                case DashboardPopupKind.FuelLowWarning:
                    GaugeComponents.appendComplicationGlyph(buf, 1, plaqueX, cardY, 52.0, 52.0, [1, 1, 1, vis], [1, 1, 1, vis], 0.0, 0.18, (reading.elapsedSeconds ?? 0.0) * 3.0);
                    GaugeComponents.appendComplicationGlyph(buf, 2, plaqueX, cardY - 5.0, 17.0, 19.0, [1.0, 0.76, 0.28, vis]);
                    break;
                case DashboardPopupKind.CrewChatMessage:
                    GaugeComponents.appendComplicationGlyph(buf, 4, plaqueX, cardY, 52.0, 52.0, [1, 1, 1, vis], [1, 1, 1, vis], 0.0, 1.0);
                    break;
                case DashboardPopupKind.HazardProximityAlert:
                    GaugeComponents.appendComplicationGlyph(buf, 5, plaqueX, cardY, 52.0, 52.0, [1, 1, 1, vis]);
                    break;
                case DashboardPopupKind.EmergencySosReady:
                    GaugeComponents.appendComplicationGlyph(buf, 0, plaqueX, cardY, 52.0, 52.0, [0.92, 0.27, 0.22, vis], [0.54, 0.13, 0.11, vis]);
                    GaugeComponents.appendText(buf, typeface, "SOS", plaqueX, cardY + 1.0, 11.5, [1, 1, 1, vis], "center", 0.8, 0.03);
                    break;
                case DashboardPopupKind.TirePressureWarning:
                    GaugeComponents.appendComplicationGlyph(buf, 10, plaqueX, cardY, 46.0, 46.0, accent);
                    break;
                case DashboardPopupKind.RangeForecastAdvisory:
                default:
                    GaugeComponents.appendComplicationGlyph(buf, 6, plaqueX, cardY, 48.0, 48.0, [1, 1, 1, vis]);
                    break;
            }

            const textLeft = plaqueX + 38.0;
            GaugeComponents.appendText(buf, typeface, p.headline, textLeft, cardY - 14.0, 16.5, [0.99, 0.99, 1.0, vis], "left", 0.4, 0.03, 0.0, [0, 0, 0, 0], 0.96);
            GaugeComponents.appendText(buf, typeface, p.subline, textLeft, cardY + 5.0, 12.0, [0.72, 0.75, 0.82, 0.94 * vis], "left", 0.3, 0.015, 0.0, [0, 0, 0, 0], 0.96);

            const timerTxt = `${Math.max(0.0, p.remainingSec).toFixed(1)}s`;
            GaugeComponents.appendText(buf, typeface, timerTxt, centerX + 0.5 * cardW - 22.0, cardY - 14.0, 12.5, accent, "right", 0.3, 0.025);

            const barW    = cardW - 108.0;
            const barLeft = textLeft;
            const barY    = cardY + 22.0;
            const ratio   = clamp01(p.remainingSec / Math.max(p.totalSec, 0.1));

            appendLineCapsule(buf, barLeft, barY, barLeft + barW, barY, 3.6, [0.18, 0.20, 0.26, 0.88 * vis]);
            if (ratio > 0.02)
            {
                appendLineCapsule(buf, barLeft, barY, barLeft + barW * ratio, barY, 3.6, accent, 2.5);
            }
        }
    }

    encodeSurface(buf, typeface, reading, config)
    {
        buf.resetCycle();
        this.lastWidthPx  = buf.widthPx;
        this.lastHeightPx = buf.heightPx;

        this.advancePopupLifecycle(reading, config);

        const layout = config.widgetLayout ?? WidgetLayoutMode.CircularComplications;
        if (layout === WidgetLayoutMode.Hidden)
        {
            // Render clean obsidian standby face on the physical 3D dashboard display
            GaugeComponents.appendRoundedPanel(buf, {
                centerX: 0.5 * buf.widthPx,
                centerY: 0.5 * buf.heightPx,
                widthPx: buf.widthPx,
                heightPx: buf.heightPx,
                cornerRadiusPx: 0.0,
                gradientMode: 1.0,
                primaryColor: [0.020, 0.022, 0.030, 1.0],
                secondaryColor: [0.012, 0.014, 0.020, 1.0],
            });
            GaugeComponents.appendText(
                buf, typeface, "Dashboard Display Standby",
                0.5 * buf.widthPx, 0.5 * buf.heightPx, 16.0, [0.34, 0.37, 0.44, 0.65], "center", 0.5
            );
            return;
        }

        let popupPush01 = 0.0;
        for (const p of this.activePopups)
        {
            const vis = smoothStep01(p.ageSec / 0.22) * smoothStep01(p.remainingSec / 0.32);
            popupPush01 = Math.max(popupPush01, vis);
        }

        // Deep-obsidian OLED physical dashboard display canvas
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 0.5 * buf.widthPx,
            centerY: 0.5 * buf.heightPx,
            widthPx: buf.widthPx,
            heightPx: buf.heightPx,
            cornerRadiusPx: 0.0,
            gradientMode: 1.0,
            primaryColor: [0.028, 0.030, 0.040, 1.0],
            secondaryColor: [0.018, 0.020, 0.026, 1.0],
        });

        switch (layout)
        {
            case WidgetLayoutMode.CircularComplications:
                this.appendComplicationMatrix(buf, typeface, reading, false, popupPush01);
                break;
            case WidgetLayoutMode.HorologicalComplications:
                this.appendHorologicalMatrix(buf, typeface, reading, config, popupPush01);
                break;
            case WidgetLayoutMode.BentoTelemetryCards:
                this.appendBentoTelemetrySuite(buf, typeface, reading, config, false, popupPush01);
                break;
            case WidgetLayoutMode.HybridDriverDock:
                this.appendComplicationMatrix(buf, typeface, reading, true, popupPush01);
                this.appendBentoTelemetrySuite(buf, typeface, reading, config, true, popupPush01);
                break;
            case WidgetLayoutMode.TransientPopupsOnly:
                GaugeComponents.appendText(
                    buf, typeface, "Dashboard Standby  -  Active Alerts Only",
                    0.5 * buf.widthPx, 0.46 * buf.heightPx, 18.0, [0.42, 0.45, 0.52, 0.72], "center", 0.5
                );
                break;
            default:
                break;
        }

        this.appendBottomNavigationDock(buf, typeface, layout);
        this.appendTransientPopups(buf, typeface, reading);
    }

    evaluateSurfaceTouch(normU, normV)
    {
        const w  = this.lastWidthPx;
        const h  = this.lastHeightPx;
        const px = normU * w;
        const py = normV * h;

        // 1. Check active popup tap-to-dismiss (side-by-side top shelf at Y = 48 px)
        const twoActive = this.activePopups.length >= 2;
        const cardW     = twoActive ? 568.0 : 580.0;
        for (let idx = 0; idx < this.activePopups.length; idx++)
        {
            const cx = twoActive
                ? (idx === 0 ? (0.5 * w - 0.5 * cardW - 12.0) : (0.5 * w + 0.5 * cardW + 12.0))
                : (0.5 * w);
            if (Math.abs(px - cx) <= 0.5 * cardW && Math.abs(py - 48.0) <= 38.0)
            {
                return { layoutChanged: false, selectedLayout: -1, dismissedPopupIdx: idx };
            }
        }

        // 2. Check 5-slot bottom navigation dock tabs (Rings | Chrono | Purple Orb | Stats | Hybrid)
        if (py >= h - 78.0)
        {
            if (normU < 0.225)      return { layoutChanged: true, selectedLayout: WidgetLayoutMode.CircularComplications,    dismissedPopupIdx: -1 };
            else if (normU < 0.405) return { layoutChanged: true, selectedLayout: WidgetLayoutMode.HorologicalComplications, dismissedPopupIdx: -1 };
            else if (normU < 0.595) return { layoutChanged: true, selectedLayout: -2, /* cycle next */                       dismissedPopupIdx: -1 };
            else if (normU < 0.775) return { layoutChanged: true, selectedLayout: WidgetLayoutMode.BentoTelemetryCards,      dismissedPopupIdx: -1 };
            else                    return { layoutChanged: true, selectedLayout: WidgetLayoutMode.HybridDriverDock,         dismissedPopupIdx: -1 };
        }

        return { layoutChanged: false, selectedLayout: -1, dismissedPopupIdx: -1 };
    }
}
