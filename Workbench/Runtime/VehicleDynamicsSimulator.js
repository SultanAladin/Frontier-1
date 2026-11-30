/*============================================================================================================================================
                                                VEHICLEDYNAMICSSIMULATOR.JS
============================================================================================================================================*/
// 🧩 Closed-loop Proving Ground telemetry lap + manual WASD driving physics & 3D CockpitSurfaceRegister ray-quad touch solver

function vecAdd(a, b) { return [a[0] + b[0], a[1] + b[1], a[2] + b[2]]; }
function vecSub(a, b) { return [a[0] - b[0], a[1] - b[1], a[2] - b[2]]; }
function vecScale(a, s) { return [a[0] * s, a[1] * s, a[2] * s]; }
function vecDot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function vecCross(a, b)
{
    return [
        a[1] * b[2] - a[2] * b[1],
        a[2] * b[0] - a[0] * b[2],
        a[0] * b[1] - a[1] * b[0],
    ];
}
function vecNormalize(v)
{
    const l = Math.hypot(v[0], v[1], v[2]) || 1.0;
    return [v[0] / l, v[1] / l, v[2] / l];
}
function rotateYawZ(v, yaw)
{
    const c = Math.cos(yaw), s = Math.sin(yaw);
    return [v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2]];
}

// Exact ControlVehicle 3D Cockpit Display Coordinates (matches CockpitSurfaceRegister.cpp 1:1)
export const ControlVehicleSurfaces = [
    {
        slot: "windshieldHud",
        localCenter: [0.97, 0.34, 1.355],
        localRight:  [0.0, -1.0, 0.0],
        localUp:     [-0.55470, 0.0, 0.83205],
        halfSizeMeters: [0.19, 0.08],
        collimated: true,
        focalDistanceMeters: 2.40,
        virtualScale: 2.35,
        luminanceGain: 1.35,
        glassTintOpacity: 0.24,
        interactiveTouch: false,
    },
    {
        slot: "instrumentCluster",
        localCenter: [0.72, 0.34, 1.155],
        localRight:  [0.0, -1.0, 0.0],
        localUp:     [0.20791, 0.0, 0.97815],
        halfSizeMeters: [0.18, 0.0675],
        collimated: false,
        focalDistanceMeters: 0.0,
        virtualScale: 1.0,
        luminanceGain: 1.10,
        glassTintOpacity: 0.08,
        interactiveTouch: false,
    },
    {
        slot: "centerConsoleHmi",
        localCenter: [0.65, -0.07, 1.115],
        localRight:  [-0.34202, -0.93969, 0.0],
        localUp:     [0.13156, -0.04788, 0.99015],
        halfSizeMeters: [0.185, 0.105],
        collimated: false,
        focalDistanceMeters: 0.0,
        virtualScale: 1.0,
        luminanceGain: 1.08,
        glassTintOpacity: 0.06,
        interactiveTouch: true,
    },
];

export const DriverEyeLocal  = [-0.18, 0.34, 1.40];
export const DriverLookLocal = [ 1.80, 0.14, 1.24];

export function buildWorldSurfaceDescriptors(vehicleOrigin, vehicleYaw)
{
    const driverWorldEye = vecAdd(vehicleOrigin, rotateYawZ(DriverEyeLocal, vehicleYaw));
    return ControlVehicleSurfaces.map(spec => {
        const wCenter = vecAdd(vehicleOrigin, rotateYawZ(spec.localCenter, vehicleYaw));
        const wRight  = vecNormalize(rotateYawZ(spec.localRight, vehicleYaw));
        const wUp     = vecNormalize(rotateYawZ(spec.localUp, vehicleYaw));
        const wNormal = vecNormalize(vecCross(wRight, wUp));

        let vOrigin = wCenter, vRight = wRight, vUp = wUp, vNormal = wNormal;
        let vHalf   = spec.halfSizeMeters;

        if (spec.collimated)
        {
            const sight = vecNormalize(vecSub(wCenter, driverWorldEye));
            vOrigin = vecAdd(driverWorldEye, vecScale(sight, spec.focalDistanceMeters));
            vNormal = sight;
            vRight  = vecNormalize(vecCross(sight, [0, 0, 1]));
            vUp     = vecNormalize(vecCross(vRight, sight));
            vHalf   = [spec.halfSizeMeters[0] * spec.virtualScale, spec.halfSizeMeters[1] * spec.virtualScale];
        }

        return {
            ...spec,
            worldCenter: wCenter,
            worldRight:  wRight,
            worldUp:     wUp,
            worldNormal: wNormal,
            virtualOrigin: vOrigin,
            virtualRight:  vRight,
            virtualUp:     vUp,
            virtualNormal: vNormal,
            virtualHalfMeters: vHalf,
        };
    });
}

export function intersectRayWithHmiSurface(rayOrigin, rayDir, worldSurfaces)
{
    const dir = vecNormalize(rayDir);
    let best = null;
    for (const s of worldSurfaces)
    {
        if (!s.interactiveTouch) continue;
        const denom = vecDot(dir, s.worldNormal);
        if (Math.abs(denom) < 1.0e-5) continue;
        const t = vecDot(vecSub(s.worldCenter, rayOrigin), s.worldNormal) / denom;
        if (t <= 0.01) continue;
        const hitPt = vecAdd(rayOrigin, vecScale(dir, t));
        const rel   = vecSub(hitPt, s.worldCenter);
        const lx    = vecDot(rel, s.worldRight);
        const ly    = vecDot(rel, s.worldUp);
        if (Math.abs(lx) <= s.halfSizeMeters[0] && Math.abs(ly) <= s.halfSizeMeters[1])
        {
            const u = lx / (2.0 * s.halfSizeMeters[0]) + 0.5;
            const v = 0.5 - ly / (2.0 * s.halfSizeMeters[1]);
            if (!best || t < best.t) best = { u, v, t };
        }
    }
    return best;
}

//------------------------------------------------------------------------------------------------------------------------
//                                      LIVE POWERTRAIN & PROVING-GROUND DYNAMICS
//------------------------------------------------------------------------------------------------------------------------

export class VehicleDynamicsSimulator
{
    constructor()
    {
        this.autoPilot = true;
        this.paused    = false;
        this.keys      = new Set();
        this.wheelSpin = 0.0;
        this.posX      = 0.0;
        this.posY      = 0.0;
        this.yaw       = 0.0;
        this.prevSpeedMps = 34.0;

        this.reading = {
            elapsedSeconds: 0.0,
            deltaSeconds: 1.0 / 60.0,
            speedKph: 142.0,
            engineRpm: 4600.0,
            redlineRpm: 7500.0,
            maximumRpm: 8500.0,
            activeGear: 3,
            throttle01: 0.72,
            brake01: 0.0,
            steeringNormalized: 0.0,
            turboBoostBar: 0.92,
            engineTorqueNm: 540.0,
            enginePowerKw: 310.0,
            coolantCelsius: 89.0,
            oilCelsius: 97.0,
            fuelLevel01: 0.76,
            batteryState01: 0.84,
            lateralG: 0.0,
            longitudinalG: 0.32,
            aeroDownforceNewtons: 940.0,
            odometerKm: 1284.4,
            estimatedRangeKm: 342.0,
            navTurnDeltaDeg: 38.0,
            navDistanceMeters: 280.0,
            speedLimitKph: 120.0,
            leadGapMeters: 38.0,
            leftSignalActive: false,
            rightSignalActive: false,
            corners: [
                { tyreSurfaceCelsius: 84, brakeRotorCelsius: 310, pressureBar: 2.38, slipRatio01: 0.06, verticalLoadNewtons: 3750 },
                { tyreSurfaceCelsius: 86, brakeRotorCelsius: 320, pressureBar: 2.40, slipRatio01: 0.07, verticalLoadNewtons: 3820 },
                { tyreSurfaceCelsius: 91, brakeRotorCelsius: 295, pressureBar: 2.36, slipRatio01: 0.11, verticalLoadNewtons: 4050 },
                { tyreSurfaceCelsius: 93, brakeRotorCelsius: 300, pressureBar: 2.38, slipRatio01: 0.12, verticalLoadNewtons: 4120 },
            ],
        };
    }

    advance(dt, config)
    {
        const clampedDt = Math.min(Math.max(dt, 0.001), 0.05);
        if (this.paused)
        {
            this.reading.deltaSeconds = 0.0;
            return;
        }

        const r = this.reading;
        r.deltaSeconds   = clampedDt;
        r.elapsedSeconds += clampedDt;
        const t          = r.elapsedSeconds;

        const gearRatios = [3.82, 2.36, 1.68, 1.31, 1.05, 0.86]; // 6-speed close-ratio sequential
        const finalDrive = 3.70;
        const tyreRadius = 0.345;

        if (this.autoPilot)
        {
            // Dynamic 18-second circuit sector cycle: hard launch -> 4-5-6 upshifts -> braking zone with rev-match downshifts -> apex sweep!
            const phase = (t % 18.0) / 18.0;
            let targetSpeed = 180.0;
            let steerTarget = 0.0;
            if (phase < 0.42)
            {
                // Full-throttle straightaway pull up to 258 km/h!
                targetSpeed = 108.0 + (phase / 0.42) * 150.0;
                r.throttle01 = 0.94;
                r.brake01    = 0.0;
                steerTarget  = 0.08 * Math.sin(t * 1.4);
            }
            else if (phase < 0.62)
            {
                // Heavy trail-braking zone into Hairpin Turn 4!
                const bp = (phase - 0.42) / 0.20;
                targetSpeed = 258.0 - bp * 146.0;
                r.throttle01 = 0.05;
                r.brake01    = 0.88 * Math.sin(bp * Math.PI);
                steerTarget  = 0.35 * bp;
            }
            else if (phase < 0.82)
            {
                // High-lateral-G apex cornering + mid-corner throttle maintenance
                const cp = (phase - 0.62) / 0.20;
                targetSpeed = 112.0 + cp * 36.0;
                r.throttle01 = 0.58 + 0.25 * cp;
                r.brake01    = 0.0;
                steerTarget  = 0.52 * Math.cos(cp * Math.PI * 0.8);
            }
            else
            {
                // Corner exit power-down!
                const ep = (phase - 0.82) / 0.18;
                targetSpeed = 148.0 + ep * 42.0;
                r.throttle01 = 0.92;
                r.brake01    = 0.0;
                steerTarget  = -0.28 * Math.sin(ep * Math.PI);
            }

            r.speedKph += (targetSpeed - r.speedKph) * Math.min(1.0, clampedDt * 4.5);
            r.steeringNormalized += (steerTarget - r.steeringNormalized) * Math.min(1.0, clampedDt * 6.0);
        }
        else
        {
            const w = this.keys.has("KeyW") || this.keys.has("ArrowUp");
            const s = this.keys.has("KeyS") || this.keys.has("ArrowDown") || this.keys.has("Space");
            const a = this.keys.has("KeyA") || this.keys.has("ArrowLeft");
            const d = this.keys.has("KeyD") || this.keys.has("ArrowRight");

            r.throttle01 += ((w ? 1.0 : 0.0) - r.throttle01) * Math.min(1.0, clampedDt * 9.0);
            r.brake01    += ((s ? 1.0 : 0.0) - r.brake01) * Math.min(1.0, clampedDt * 11.0);
            const stTarget = (a ? 0.65 : 0.0) + (d ? -0.65 : 0.0);
            r.steeringNormalized += (stTarget - r.steeringNormalized) * Math.min(1.0, clampedDt * 7.5);

            const drag = 0.00045 * r.speedKph * r.speedKph + 1.8;
            const accelKphPerSec = r.throttle01 * 48.0 - r.brake01 * 88.0 - drag * 0.28;
            r.speedKph = Math.max(0.0, Math.min(308.0, r.speedKph + accelKphPerSec * clampedDt));
        }

        // Automatic Sport Sequential Gear Selection from Wheel Speed
        const speedMps = r.speedKph / 3.6;
        const wheelRpm = (speedMps / (2.0 * Math.PI * tyreRadius)) * 60.0;
        let chosenGear = 1;
        for (let g = 1; g <= 6; g++)
        {
            const candRpm = wheelRpm * gearRatios[g - 1] * finalDrive;
            chosenGear = g;
            if (candRpm < 7350.0) break;
        }
        r.activeGear = r.speedKph < 1.0 && r.throttle01 < 0.05 ? 0 : chosenGear;

        const mechRpm = r.activeGear > 0
            ? Math.max(920.0, wheelRpm * gearRatios[r.activeGear - 1] * finalDrive)
            : 900.0 + r.throttle01 * 5500.0;
        const revMatchBlip = r.brake01 * 420.0 * Math.max(0.0, Math.sin(t * 9.0));
        r.engineRpm = Math.min(r.maximumRpm, mechRpm + revMatchBlip);

        // VR38 Twin-Turbo Boost, Torque & Power
        const rpmFactor = Math.sin(Math.min(1.0, (r.engineRpm - 800.0) / 7200.0) * Math.PI * 0.86);
        const targetBoost = -0.38 + r.throttle01 * (0.65 + 1.15 * Math.min(1.0, r.engineRpm / 5200.0));
        r.turboBoostBar += (targetBoost - r.turboBoostBar) * Math.min(1.0, clampedDt * 7.0);
        r.engineTorqueNm = Math.max(95.0, (190.0 + 465.0 * rpmFactor) * (0.22 + 0.78 * r.throttle01));
        r.enginePowerKw  = (r.engineTorqueNm * r.engineRpm) / 9549.0;

        // Accelerations & Aero
        const rawLonG = ((speedMps - this.prevSpeedMps) / clampedDt) / 9.81;
        this.prevSpeedMps = speedMps;
        r.longitudinalG += (Math.max(-1.45, Math.min(1.25, rawLonG)) - r.longitudinalG) * Math.min(1.0, clampedDt * 8.0);
        const targetLatG = r.steeringNormalized * Math.min(1.35, (speedMps * speedMps) / 2600.0);
        r.lateralG += (targetLatG - r.lateralG) * Math.min(1.0, clampedDt * 8.0);
        r.aeroDownforceNewtons = (config.activeAeroEnabled ? 0.036 : 0.021) * r.speedKph * r.speedKph;

        // Corner Loads & Thermal
        const latTrans = r.lateralG * 920.0;
        const lonTrans = r.longitudinalG * 680.0;
        const loads = [
            3850 - lonTrans + latTrans,
            3850 - lonTrans - latTrans,
            4050 + lonTrans + latTrans,
            4050 + lonTrans - latTrans,
        ];
        for (let i = 0; i < 4; i++)
        {
            const c = r.corners[i];
            c.verticalLoadNewtons = Math.max(1200.0, loads[i]);
            const driftBonus = (config.driveProfile === 3 && i >= 2) ? 0.16 : 0.0;
            c.slipRatio01 = Math.min(0.45, 0.02 + Math.abs(r.lateralG) * 0.12 + r.throttle01 * (i >= 2 ? 0.09 : 0.04) + driftBonus);
            const targetTemp = 76.0 + c.slipRatio01 * 115.0 + (i >= 2 ? 5.0 : 0.0);
            c.tyreSurfaceCelsius += (targetTemp - c.tyreSurfaceCelsius) * Math.min(1.0, clampedDt * 0.8);
            c.pressureBar = 2.25 + (c.tyreSurfaceCelsius - 65.0) * 0.0045;
        }

        // Advance world motion along track (gentle weaves inside lane!)
        this.posX += speedMps * clampedDt;
        const targetLaneY = Math.max(-5.2, Math.min(5.2, this.posY + r.steeringNormalized * speedMps * 0.14 * clampedDt));
        this.posY = targetLaneY * 0.992;
        this.yaw  = r.steeringNormalized * 0.085;
        this.wheelSpin = (this.wheelSpin + (speedMps / tyreRadius) * clampedDt) % (Math.PI * 2.0);

        r.odometerKm += (speedMps * clampedDt) * 0.001;
        r.navDistanceMeters = 400.0 - ((this.posX * 0.8) % 380.0);
        r.navTurnDeltaDeg   = Math.sin(this.posX * 0.006) >= 0 ? 42.0 : -42.0;
    }
}
