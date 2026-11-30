/*============================================================================================================================================
                                               WINDSHIELDOPTICALHUDENCODER.JS
============================================================================================================================================*/
// 🧩 Modular GPU primitive encoder for Surface 1: Collimated Windshield Optical Head-Up Display (1024x512)

import { GaugeComponents, SpringDamperSolver, resolveProfileAccent } from "../Runtime/ModularGaugeComponents.js";

export class WindshieldOpticalHudEncoder
{
    static WidthPx  = 1024;
    static HeightPx = 512;

    constructor()
    {
        this.rpmSpring   = new SpringDamperSolver(26.0, 0.80, 900.0);
        this.speedSpring = new SpringDamperSolver(18.0, 0.88, 0.0);
        this.gLatSpring  = new SpringDamperSolver(16.0, 0.78, 0.0);
        this.gLonSpring  = new SpringDamperSolver(16.0, 0.78, 0.0);
    }

    encodeSurface(buf, typeface, reading, config)
    {
        buf.resetCycle();
        if (!config.windshieldHudEnabled) return;

        const dt         = reading.deltaSeconds;
        const smoothRpm  = this.rpmSpring.advance(reading.engineRpm, dt);
        const smoothSpd  = this.speedSpring.advance(reading.speedKph, dt);
        const smoothGLat = this.gLatSpring.advance(reading.lateralG, dt);
        const smoothGLon = this.gLonSpring.advance(reading.longitudinalG, dt);

        const lum    = Math.max(0.25, Math.min(2.0, config.hudBrightness));
        const accent = resolveProfileAccent(config.driveProfile);
        const cyan   = [0.22 * lum, 0.94 * lum, 0.98 * lum, 0.96];
        const mint   = [accent[0] * lum, accent[1] * lum, accent[2] * lum, 0.96];
        const white  = [0.92 * lum, 0.98 * lum, 1.00 * lum, 0.98];

        // 1. Progressive Shift-Light Chevron Array
        const rpmFrac   = Math.max(0.0, Math.min(1.0, smoothRpm / Math.max(1000.0, reading.maximumRpm)));
        const shiftGate = 0.50;
        const shiftProg = Math.max(0.0, Math.min(1.0, (rpmFrac - shiftGate) / (0.94 - shiftGate)));
        const flash     = (smoothRpm >= reading.redlineRpm * 0.985) && (Math.sin(reading.elapsedSeconds * 34.0) > 0.0);

        for (let pair = 0; pair < 6; pair++)
        {
            const thresh = (pair + 0.5) / 6.0;
            const lit    = flash || (shiftProg >= thresh);
            let col      = [0.16, 0.32, 0.36, 0.24];
            if (lit)
            {
                if (pair < 2) col = [0.24 * lum, 0.95 * lum, 0.60 * lum, 0.98];
                else if (pair < 4) col = [1.0 * lum, 0.76 * lum, 0.20 * lum, 0.98];
                else col = [1.0 * lum, 0.26 * lum, 0.28 * lum, 1.0];
            }
            const offX = 250.0 - pair * 38.0;
            GaugeComponents.appendChevronSignal(buf, 512.0 - offX, 54.0, 14.0, 2.8, 8.0, 0.0, lit ? 9.0 : 0.0, col);
            GaugeComponents.appendChevronSignal(buf, 512.0 + offX, 54.0, 14.0, 2.8, 8.0, Math.PI, lit ? 9.0 : 0.0, col);
        }

        // 2. Optical Horizon RPM Arc
        GaugeComponents.appendCircularArc(buf, {
            centerX: 512.0, centerY: 420.0,
            innerRadiusPx: 326.0, outerRadiusPx: 334.0,
            startAngleRad: -Math.PI * 0.66, sweepAngleRad: Math.PI * 0.32,
            startColor: [0.15, 0.32, 0.38, 0.30], endColor: [0.15, 0.32, 0.38, 0.30],
        });
        if (rpmFrac > 0.01)
        {
            const hiCol = rpmFrac > 0.85 ? [1.0, 0.30, 0.28, 1.0] : mint;
            GaugeComponents.appendCircularArc(buf, {
                centerX: 512.0, centerY: 420.0,
                innerRadiusPx: 325.0, outerRadiusPx: 335.0,
                startAngleRad: -Math.PI * 0.66, sweepAngleRad: Math.PI * 0.32 * rpmFrac,
                haloRadiusPx: 9.0, startColor: cyan, endColor: hiCol,
            });
        }

        // 3. Speed Readout + Gear Capsule
        GaugeComponents.appendRollingSpeed(buf, typeface, smoothSpd, 462.0, 248.0, 88.0, cyan, 0.55, [0.10, 0.72, 0.88, 0.85]);
        GaugeComponents.appendText(buf, typeface, "KM/H", 462.0, 314.0, 17.0, mint, "center", 1.8, 0.02);

        const gearText = reading.activeGear < 0 ? "R" : (reading.activeGear === 0 ? "N" : String(Math.min(99, reading.activeGear)));
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 616.0, centerY: 248.0, widthPx: 74.0, heightPx: 86.0,
            cornerRadiusPx: 14.0, borderThicknessPx: 2.0, haloRadiusPx: 8.0,
            primaryColor: [0.04, 0.14, 0.18, 0.38], secondaryColor: flash ? [1.0, 0.30, 0.30, 1.0] : cyan,
        });
        GaugeComponents.appendText(buf, typeface, gearText, 616.0, 240.0, 48.0, white, "center", 0.0, 0.05);
        GaugeComponents.appendText(buf, typeface, "GEAR", 616.0, 278.0, 11.5, cyan, "center", 1.2);

        // 4. Left Zone: AR Turn Curve + Speed Sign
        const turnSign = reading.navTurnDeltaDeg >= 0.0 ? 1.0 : -1.0;
        GaugeComponents.appendQuadraticBezier(buf, 168.0, 272.0, 168.0, 212.0, 168.0 + turnSign * 58.0, 204.0, 4.2, cyan, mint);
        GaugeComponents.appendChevronSignal(
            buf, 168.0 + turnSign * 62.0, 204.0, 14.0, 3.6, 8.0, turnSign > 0 ? -0.14 : Math.PI + 0.14, 7.0, mint);
        GaugeComponents.appendText(buf, typeface, `${Math.round(reading.navDistanceMeters)} M`, 192.0, 302.0, 24.0, white, "center", 1.0, 0.03);
        GaugeComponents.appendText(buf, typeface, "APEX CIRCUIT SECTOR 2", 192.0, 330.0, 12.0, cyan, "center", 0.9);

        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 134.0, centerY: 396.0, widthPx: 64.0, heightPx: 64.0,
            cornerRadiusPx: 32.0, borderThicknessPx: 5.5, haloRadiusPx: 6.0,
            primaryColor: [0.05, 0.08, 0.11, 0.55], secondaryColor: [0.98, 0.24, 0.24, 0.98],
        });
        GaugeComponents.appendText(buf, typeface, `${Math.round(reading.speedLimitKph)}`, 134.0, 396.0, 21.0, white, "center", 0.5, 0.04);

        // 5. Right Zone: Collimated G-Force Reticle + Horizon
        const gDotX = Math.max(-44.0, Math.min(44.0, smoothGLat * 32.0));
        const gDotY = Math.max(-44.0, Math.min(44.0, -smoothGLon * 32.0));
        GaugeComponents.appendCollimatedReticle(buf, 838.0, 250.0, 54.0, 1.4, gDotX, gDotY, 6.2, [0.22, 0.72, 0.84, 0.52], mint);

        const rollRad = -smoothGLat * 0.08;
        const pitchPx = Math.max(-18.0, Math.min(18.0, smoothGLon * 14.0));
        GaugeComponents.appendRoundedPanel(buf, {
            centerX: 838.0, centerY: 250.0 + pitchPx, widthPx: 92.0, heightPx: 2.4,
            cornerRadiusPx: 1.2, rotationRad: rollRad, haloRadiusPx: 4.0,
            primaryColor: cyan, secondaryColor: cyan,
        });
        const totalG = Math.hypot(smoothGLat, smoothGLon);
        GaugeComponents.appendText(buf, typeface, `${totalG.toFixed(2)} G`, 838.0, 326.0, 17.0, cyan, "center", 0.9);
        GaugeComponents.appendText(buf, typeface, `ADAS ${Math.round(reading.leadGapMeters)}M`, 838.0, 350.0, 13.0, mint, "center", 0.9);

        // Framing brackets
        for (const side of [-1.0, 1.0])
        {
            const bx = 512.0 + side * 448.0;
            GaugeComponents.appendQuadraticBezier(buf, bx - side * 18.0, 178.0, bx + side * 18.0, 266.0, bx - side * 18.0, 354.0, 1.6, [0.18, 0.65, 0.78, 0.42], [0.18, 0.65, 0.78, 0.42]);
        }

        const boostSign = reading.turboBoostBar >= 0.0 ? "+" : "";
        GaugeComponents.appendText(
            buf, typeface, `${Math.round(smoothRpm)} RPM   ${boostSign}${reading.turboBoostBar.toFixed(2)} BAR`,
            512.0, 354.0, 15.0, [0.80, 0.95, 0.98, 0.88], "center", 1.1);
    }
}
